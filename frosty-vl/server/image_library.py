"""Image publication and recoverable Trash; owned by the image-engine process.

The journal is written before moving either member of an image/sidecar pair.
Interrupted moves and confirmed purges resume at startup; collisions are never
overwritten. Permanent deletion removes only the journal's recorded file pair.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import stat
import threading
import time
from pathlib import Path
from urllib.parse import quote

TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}


def asset_id(name, prefix="image"):
    return prefix + "_" + hashlib.sha256(name.encode("utf-8")).hexdigest()[:32]


def _plain(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
        raise ValueError("Linked files and Windows reparse points are not supported")
    return info


def _name(name, types=TYPES):
    if not isinstance(name, str) or not name or name in {".", ".."} or any(c in name for c in '/\\:\x00'):
        raise ValueError("Invalid image name")
    if name.rstrip(" .") != name or Path(name).suffix.lower() not in types:
        raise ValueError("Unsupported image name")
    return name


def _digest(path):
    _plain(path)
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _write(path, data):
    temporary = path.with_name(path.name + ".tmp-" + secrets.token_hex(6))
    try:
        with temporary.open("x", encoding="utf-8") as stream:
            json.dump(data, stream, ensure_ascii=False, indent=2)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


class ImageLibrary:
    media_types = TYPES
    id_prefix = "image"
    trash_name = ".frosty-trash"
    file_prefix = "/api/images/files/"
    thumb_prefix = "/api/images/thumbs/"
    thumb_name = ".frosty-thumbs"
    thumb_size = 384
    metadata_fields = ("prompt", "effective_prompt", "seed", "mode", "width", "height",
                       "num_inference_steps", "seconds", "dwm_scale", "reference_count", "preserve_unmasked",
                       "quality")

    def _name(self, name):
        return _name(name, self.media_types)

    def _id(self, name):
        return asset_id(name, self.id_prefix)

    def __init__(self, root):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.trash = self.root / self.trash_name
        if self.trash.exists() or self.trash.is_symlink():
            _plain(self.trash)
        self.trash.mkdir(exist_ok=True)
        self.recovery_errors = []
        for entry in self._entries():
            if entry["state"] in {"moving", "restoring"}:
                try:
                    self._finish(entry)
                except (OSError, ValueError) as exc:
                    self.recovery_errors.append({"id": entry["id"], "error": str(exc)})
            elif entry["state"] == "purging":
                try:
                    self._finish_purge(entry)
                except (OSError, ValueError) as exc:
                    self.recovery_errors.append({"id": entry["id"], "error": str(exc)})

    def _path(self, name, parent=None):
        parent = parent or self.root
        _plain(parent)
        candidate = parent / name
        if candidate.exists() or candidate.is_symlink():
            if not stat.S_ISREG(_plain(candidate).st_mode):
                raise ValueError("Expected a regular file")
        if candidate.resolve().parent != parent:
            raise ValueError("File is outside image storage")
        return candidate

    def _folder(self, token):
        if not re.fullmatch(r"[a-f0-9]{32}", token):
            raise ValueError("Invalid Trash ID")
        _plain(self.trash)
        folder = self.trash / token
        if folder.exists() or folder.is_symlink():
            _plain(folder)
        if folder.resolve().parent != self.trash:
            raise ValueError("Invalid Trash location")
        return folder

    def _read(self, folder):
        path = self._path("entry.json", folder)
        entry = json.loads(path.read_text(encoding="utf-8"))
        name = self._name(entry["name"])
        if entry["id"] != folder.name or entry["asset_id"] != self._id(name):
            raise ValueError("Invalid Trash journal identity")
        if entry["state"] not in {"moving", "trashed", "restoring", "restored", "purging", "purged"}:
            raise ValueError("Invalid Trash journal state")
        files = entry["files"]
        if not isinstance(files, dict):
            raise ValueError("Invalid Trash file pair")
        if entry["state"] == "purged":
            valid_pair = not files
        else:
            valid_pair = set(files) in ({name}, {name, name + ".json"})
        if not valid_pair:
            raise ValueError("Invalid Trash file pair")
        if any(not re.fullmatch(r"[a-f0-9]{64}", value) for value in entry["files"].values()):
            raise ValueError("Invalid Trash file digest")
        return entry

    def _entries(self):
        _plain(self.trash)
        rows = []
        for folder in self.trash.iterdir():
            if not re.fullmatch(r"[a-f0-9]{32}", folder.name):
                continue
            try:
                rows.append(self._read(self._folder(folder.name)))
            except (OSError, ValueError, KeyError, TypeError):
                continue  # Never act on a malformed or redirected journal.
        return rows

    def _hidden(self):
        return {entry["name"] for entry in self._entries() if entry["state"] not in {"restored", "purged"}}

    def _finish(self, entry):
        folder = self._folder(entry["id"])
        restoring = entry["state"] == "restoring"
        source, destination = (folder, self.root) if restoring else (self.root, folder)
        # Sidecar first, image last: the visible image is the completion marker.
        names = sorted(entry["files"], key=lambda name: not name.endswith(".json"))
        for name in names:
            src, dst = self._path(name, source), self._path(name, destination)
            if src.exists() and dst.exists():
                raise FileExistsError("Restore/move conflict; existing files were kept")
            present = src if src.exists() else dst
            if not present.is_file() or _digest(present) != entry["files"][name]:
                raise ValueError("Image changed or is missing; files were kept for recovery")
        for name in names:
            src, dst = self._path(name, source), self._path(name, destination)
            if src.exists():
                # Single owning process + library lock; no overwrite by this app.
                if dst.exists():
                    raise FileExistsError("Destination already exists")
                src.rename(dst)
        entry["state"] = "restored" if restoring else "trashed"
        _write(self._path("entry.json", folder), entry)
        return entry

    def _item(self, path):
        info = _plain(path)
        metadata = {}
        try:
            sidecar = self._path(path.name + ".json")
            if sidecar.exists():
                data = json.loads(sidecar.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    metadata = data
        except (OSError, ValueError):
            pass
        fields = {key: metadata.get(key) for key in self.metadata_fields}
        item = dict(fields, id=self._id(path.name), name=path.name,
                    content_type=self.media_types[path.suffix.lower()], size=info.st_size,
                    created_at=info.st_mtime,
                    file_url=self.file_prefix + quote(path.name))
        if self.thumb_prefix:
            item["thumb_url"] = self.thumb_prefix + quote(path.name)
        return item

    def gallery(self):
        with self.lock:
            self._settle_missing_trash()
            hidden = self._hidden()
            items = []
            for path in self.root.iterdir():
                if path.name in hidden or path.suffix.lower() not in self.media_types:
                    continue
                try:
                    self._name(path.name)
                    if stat.S_ISREG(_plain(path).st_mode):
                        items.append(self._item(path))
                except (OSError, ValueError):
                    continue
            items.sort(key=lambda item: (item["created_at"], item["name"]), reverse=True)
            self._prune_sidecars()
            self._prune_thumbnails()
            return dict(ok=True, count=len(items), items=items,
                        trash_count=sum(e["state"] not in {"restored", "purged"} for e in self._entries()))

    def file(self, name):
        with self.lock:
            name = self._name(name)
            if name in self._hidden():
                raise FileNotFoundError("Image is in Trash")
            path = self._path(name)
            if not path.is_file():
                raise FileNotFoundError("Image not found")
            return path

    def thumbnail(self, name):
        """Return a cached WebP preview (longest side thumb_size) for a gallery image.

        The browser decodes this instead of the full-size original, so a large
        gallery costs megabytes rather than gigabytes of page memory.
        """
        return self._thumbnail_of(self.file(name))

    def trash_file(self, token):
        """The image of a fully trashed item, for the Trash view only."""
        with self.lock:
            entry = self._read(self._folder(token))
            if entry["state"] != "trashed":
                raise FileNotFoundError("Image is not in Trash")
            path = self._path(entry["name"], self._folder(token))
            if not path.is_file():
                raise FileNotFoundError("Image not found")
            return path

    def trash_thumbnail(self, token):
        return self._thumbnail_of(self.trash_file(token))

    def _drop_thumbnail(self, name):
        """A permanent delete must not leave a preview of the image behind."""
        folder = self.root / self.thumb_name
        if folder.is_dir() and not folder.is_symlink():
            self._path(name + ".webp", folder).unlink(missing_ok=True)

    def _settle_missing_trash(self):
        """A trashed image deleted by hand (inside .frosty-trash) leaves an entry with no
        picture: finish it as a permanent delete, so its sidecar and preview go too."""
        for entry in self._entries():
            if entry["state"] != "trashed":
                continue
            try:
                if self._path(entry["name"], self._folder(entry["id"])).is_file():
                    continue
                self._finish_purge(entry)
            except (OSError, ValueError):
                continue  # a changed sidecar or odd journal: leave it as it is

    def _prune_sidecars(self):
        """Drop settings files whose image was deleted from the output folder by hand.
        Only files that look like this app's metadata; images in Trash or in flight are skipped."""
        hidden = self._hidden()
        for sidecar in list(self.root.glob("*.json")):
            name = sidecar.name[:-len(".json")]
            if name in hidden:
                continue
            try:
                if self._path(self._name(name)).exists():
                    continue
                if any(path.name.startswith(name + ".partial-") for path in self.root.iterdir()):
                    continue  # publish() writes the settings just before the image appears
                data = json.loads(self._path(sidecar.name).read_text(encoding="utf-8"))
                if isinstance(data, dict) and {"prompt", "seed"} <= data.keys():
                    sidecar.unlink(missing_ok=True)
            except (OSError, ValueError):
                continue  # not an image's settings file, or unreadable: leave it

    def _prune_thumbnails(self):
        """Drop cached previews whose image is gone, e.g. deleted in Finder from the
        output folder or from inside Trash. Images in flight (moving/restoring) keep theirs."""
        folder = self.root / self.thumb_name
        if not folder.is_dir() or folder.is_symlink():
            return
        keep = set()
        for entry in self._entries():
            if entry["state"] in {"restored", "purged"}:
                continue
            try:
                if entry["state"] != "trashed" or self._path(entry["name"], self._folder(entry["id"])).is_file():
                    keep.add(entry["name"])
            except (OSError, ValueError):
                keep.add(entry["name"])  # unsure: keep it
        for thumb in folder.iterdir():
            if thumb.name.startswith(".") or not thumb.name.endswith(".webp"):
                continue  # temporary files of a thumbnail being written
            name = thumb.name[:-len(".webp")]
            if name in keep:
                continue
            try:
                if self._path(name).is_file():
                    continue
            except ValueError:
                continue  # not an image name this library manages
            thumb.unlink(missing_ok=True)

    def _thumbnail_of(self, source):
        folder = self.root / self.thumb_name
        if folder.is_symlink() or (folder.exists() and not folder.is_dir()):
            raise FileNotFoundError("Thumbnail cache is unavailable")
        folder.mkdir(exist_ok=True)
        target = folder / (source.name + ".webp")
        try:
            if target.stat().st_mtime >= source.stat().st_mtime:
                return target
        except FileNotFoundError:
            pass
        from PIL import Image
        with Image.open(source) as image:
            image.thumbnail((self.thumb_size, self.thumb_size))
            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            temporary = folder / (".%s.%s.tmp" % (target.name, secrets.token_hex(4)))
            try:
                image.save(temporary, "WEBP", quality=80, method=4)
                os.replace(temporary, target)
            finally:
                temporary.unlink(missing_ok=True)
        return target

    def _trash_details(self, entry):
        """Size on disk and saved metadata of a trashed image, for the Trash view."""
        details = {"size": 0}
        try:
            folder = self._folder(entry["id"])
            for name in entry["files"]:
                path = self._path(name, folder)
                if path.is_file():
                    details["size"] += path.stat().st_size
            sidecar = self._path(entry["name"] + ".json", folder)
            if entry["name"] + ".json" in entry["files"] and sidecar.is_file():
                data = json.loads(sidecar.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    details.update({key: data.get(key) for key in ("prompt", "mode", "width", "height")})
        except (OSError, ValueError):
            pass
        return details

    def trash_items(self):
        with self.lock:
            self._settle_missing_trash()
            items = []
            for entry in self._entries():
                if entry["state"] in {"restored", "purged"}:
                    continue
                item = {key: entry[key] for key in ("id", "asset_id", "name", "state", "deleted_at")}
                item.update(self._trash_details(entry))
                items.append(item)
            self._prune_sidecars()
            self._prune_thumbnails()
            return dict(ok=True, items=sorted(items, key=lambda item: item["deleted_at"], reverse=True))

    def move_to_trash(self, identifier):
        with self.lock:
            if not re.fullmatch(self.id_prefix + r"_[a-f0-9]{32}", identifier):
                raise ValueError("Invalid image ID")
            previous = next((e for e in self._entries() if e["asset_id"] == identifier and e["state"] not in {"restored", "purged"}), None)
            if previous:
                if previous["state"] in {"restoring", "purging"}:
                    raise ValueError("Restore or permanent deletion is pending; finish it first")
                return self._finish(previous) if previous["state"] == "moving" else previous
            item = next((i for i in self.gallery()["items"] if i["id"] == identifier), None)
            if not item:
                raise FileNotFoundError("Image not found")
            path = self.file(item["name"])
            files = {path.name: _digest(path)}
            sidecar = self._path(path.name + ".json")
            if sidecar.exists():
                files[sidecar.name] = _digest(sidecar)
            entry = dict(version=1, id=secrets.token_hex(16), asset_id=identifier, name=path.name,
                         deleted_at=time.time(), state="moving", files=files)
            folder = self._folder(entry["id"])
            folder.mkdir()
            _write(self._path("entry.json", folder), entry)
            return self._finish(entry)

    def restore(self, token):
        with self.lock:
            folder = self._folder(token)
            entry = self._read(folder)
            if entry["state"] == "restored":
                return entry
            if entry["state"] in {"purging", "purged"}:
                raise ValueError("Permanently deleted items cannot be restored")
            entry["state"] = "restoring"
            _write(self._path("entry.json", folder), entry)
            return self._finish(entry)

    def _validate_purge_files(self, entry, allow_missing=False):
        folder = self._folder(entry["id"])
        for name, digest in entry["files"].items():
            path = self._path(name, folder)
            if not path.exists() and allow_missing:
                continue
            if not path.is_file() or _digest(path) != digest:
                raise ValueError("Image changed or is missing; files were kept")

    def _finish_purge(self, entry):
        self._validate_purge_files(entry, allow_missing=True)
        folder = self._folder(entry["id"])
        for name in entry["files"]:
            self._path(name, folder).unlink(missing_ok=True)
        self._drop_thumbnail(entry["name"])
        entry["state"] = "purged"
        entry["files"] = {}
        _write(self._path("entry.json", folder), entry)
        return entry

    def purge_trash(self, token):
        with self.lock:
            folder = self._folder(token)
            entry = self._read(folder)
            if entry["state"] == "purged":
                return entry
            if entry["state"] not in {"trashed", "purging"}:
                raise ValueError("Only fully trashed items can be permanently deleted")
            if entry["state"] == "trashed":
                self._validate_purge_files(entry)
                entry["state"] = "purging"
                _write(self._path("entry.json", folder), entry)
            return self._finish_purge(entry)

    def purge_photo(self, identifier):
        with self.lock:
            if not any(item["id"] == identifier for item in self.gallery()["items"]):
                previous = next((entry for entry in self._entries()
                                 if entry["asset_id"] == identifier and entry["state"] == "purged"), None)
                if previous:
                    return previous
                raise FileNotFoundError("Image is not in the collection; use its Trash ID to delete from Trash")
            entry = self.move_to_trash(identifier)
            return self.purge_trash(entry["id"])

    def publish(self, image, name, metadata):
        with self.lock:
            target = self._path(self._name(name))
            sidecar = self._path(name + ".json")
            if target.exists() or sidecar.exists():
                raise FileExistsError("Output name already exists")
            temporary = self._path(name + ".partial-" + secrets.token_hex(6))
            try:
                image.save(temporary, format="PNG")
                _write(sidecar, metadata)
                temporary.rename(target)
            finally:
                temporary.unlink(missing_ok=True)
            return self._item(target)
