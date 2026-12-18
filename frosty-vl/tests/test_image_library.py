import json
import sys
from pathlib import Path

import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server.image_library import ImageLibrary, asset_id


def sample(library, name="one.png"):
    return library.publish(Image.new("RGBA", (16, 16), (10, 20, 30, 40)), name,
                           {"prompt": "A blue square", "seed": 42, "dwm_scale": 0.5})


def test_trash_restore_pair_survives_restart(tmp_path):
    library = ImageLibrary(tmp_path)
    item = sample(library)
    before = {name: (tmp_path / name).read_bytes() for name in ["one.png", "one.png.json"]}
    moved = library.move_to_trash(item["id"])
    assert library.gallery()["items"] == []
    assert library.move_to_trash(item["id"])["id"] == moved["id"]
    with pytest.raises(FileNotFoundError):
        library.file("one.png")
    restarted = ImageLibrary(tmp_path)
    assert restarted.trash_items()["items"][0]["state"] == "trashed"
    assert restarted.restore(moved["id"])["state"] == "restored"
    assert restarted.restore(moved["id"])["state"] == "restored"
    assert restarted.gallery()["items"][0]["dwm_scale"] == 0.5
    for name, data in before.items():
        assert (tmp_path / name).read_bytes() == data


def test_legacy_without_sidecar_and_video_untouched(tmp_path):
    Image.new("RGB", (8, 8)).save(tmp_path / "legacy.jpg")
    (tmp_path / "clip.mp4").write_bytes(b"video")
    library = ImageLibrary(tmp_path)
    assert library.gallery()["count"] == 1
    entry = library.move_to_trash(asset_id("legacy.jpg"))
    library.restore(entry["id"])
    assert (tmp_path / "clip.mp4").read_bytes() == b"video"
    assert not (tmp_path / "legacy.jpg.json").exists()


@pytest.mark.parametrize("phase", ["moving", "restoring"])
def test_partial_move_recovers_on_restart(tmp_path, monkeypatch, phase):
    library = ImageLibrary(tmp_path)
    item = sample(library)
    entry = library.move_to_trash(item["id"]) if phase == "restoring" else None
    real_rename = Path.rename
    def fail_media(source, target):
        if source.name == "one.png":
            raise PermissionError("simulated Windows file lock")
        return real_rename(source, target)
    with monkeypatch.context() as patch:
        patch.setattr(Path, "rename", fail_media)
        with pytest.raises(PermissionError):
            library.restore(entry["id"]) if entry else library.move_to_trash(item["id"])
        assert library.gallery()["items"] == []
        assert library.trash_items()["items"][0]["state"] == phase
    recovered = ImageLibrary(tmp_path)
    assert recovered.recovery_errors == []
    assert recovered.gallery()["count"] == (1 if phase == "restoring" else 0)
    if phase == "moving":
        recovered.restore(recovered.trash_items()["items"][0]["id"])
    assert (tmp_path / "one.png").is_file() and (tmp_path / "one.png.json").is_file()


def test_restore_conflict_keeps_both_versions(tmp_path):
    library = ImageLibrary(tmp_path)
    entry = library.move_to_trash(sample(library)["id"])
    (tmp_path / "one.png").write_bytes(b"new file must survive")
    with pytest.raises(FileExistsError):
        library.restore(entry["id"])
    assert (tmp_path / "one.png").read_bytes() == b"new file must survive"
    assert (library.trash / entry["id"] / "one.png").is_file()


def test_redirected_sidecar_is_not_moved(tmp_path):
    library = ImageLibrary(tmp_path)
    Image.new("RGB", (8, 8)).save(tmp_path / "legacy.png")
    outside = tmp_path.parent / (tmp_path.name + "-outside.json")
    outside.write_text('{}')
    try:
        (tmp_path / "legacy.png.json").symlink_to(outside)
    except OSError:
        pytest.skip("Creating symlinks is not permitted on this host")
    with pytest.raises(ValueError):
        library.move_to_trash(asset_id("legacy.png"))
    assert outside.read_text() == '{}'
    assert (tmp_path / "legacy.png").exists()


def test_arbitrary_paths_and_invalid_ids_rejected(tmp_path):
    library = ImageLibrary(tmp_path)
    sample(library)
    for name in ["../one.png", "..\\one.png", "C:one.png", "one.png "]:
        with pytest.raises(ValueError):
            library.file(name)
    with pytest.raises(ValueError):
        library.restore("../outside")
    with pytest.raises(ValueError):
        library.move_to_trash("one.png")
    assert library.gallery()["count"] == 1


def test_publish_does_not_expose_half_pair(tmp_path, monkeypatch):
    library = ImageLibrary(tmp_path)
    real_rename = Path.rename
    def inspect_final(source, target):
        if target.name == "one.png":
            assert library.gallery()["count"] == 0
            assert json.loads((tmp_path / "one.png.json").read_text())["seed"] == 42
        return real_rename(source, target)
    monkeypatch.setattr(Path, "rename", inspect_final)
    sample(library)
    assert library.gallery()["count"] == 1


def test_double_publication_never_overwrites(tmp_path):
    library = ImageLibrary(tmp_path)
    sample(library)
    before = (tmp_path / "one.png").read_bytes()
    with pytest.raises(FileExistsError):
        sample(library)
    assert (tmp_path / "one.png").read_bytes() == before


@pytest.mark.parametrize("source", ["photos", "trash"])
def test_permanent_delete_removes_only_selected_pair_and_survives_restart(tmp_path, source):
    library = ImageLibrary(tmp_path)
    selected = sample(library)
    keep = sample(library, "keep.png")
    if source == "photos":
        result = library.purge_photo(selected["id"])
        assert library.purge_photo(selected["id"])["state"] == "purged"
    else:
        entry = library.move_to_trash(selected["id"])
        (library.trash / entry["id"] / "unrelated.txt").write_text("keep")
        result = library.purge_trash(entry["id"])
        assert (library.trash / entry["id"] / "unrelated.txt").read_text() == "keep"
    folder = library.trash / result["id"]
    assert result["state"] == "purged" and result["files"] == {}
    for parent in (tmp_path, folder):
        assert not (parent / "one.png").exists()
        assert not (parent / "one.png.json").exists()
    restarted = ImageLibrary(tmp_path)
    assert restarted.gallery()["items"][0]["id"] == keep["id"]
    assert restarted.gallery()["trash_count"] == 0
    assert restarted.trash_items()["items"] == []
    assert restarted.purge_trash(result["id"])["state"] == "purged"
    with pytest.raises(ValueError, match="cannot be restored"):
        restarted.restore(result["id"])
    # A new image with the same name remains visible and can be independently deleted.
    replacement = sample(restarted)
    assert restarted.file("one.png").exists()
    assert restarted.purge_photo(replacement["id"])["id"] != result["id"]


def test_interrupted_permanent_delete_resumes_only_recorded_pair(tmp_path, monkeypatch):
    library = ImageLibrary(tmp_path)
    entry = library.move_to_trash(sample(library)["id"])
    real_unlink = Path.unlink
    def fail_sidecar(path, *args, **kwargs):
        if path.name == "one.png.json":
            raise PermissionError("simulated file lock")
        return real_unlink(path, *args, **kwargs)
    with monkeypatch.context() as patch:
        patch.setattr(Path, "unlink", fail_sidecar)
        with pytest.raises(PermissionError):
            library.purge_trash(entry["id"])
    folder = library.trash / entry["id"]
    assert not (folder / "one.png").exists()
    assert (folder / "one.png.json").exists()
    assert json.loads((folder / "entry.json").read_text())["state"] == "purging"
    recovered = ImageLibrary(tmp_path)
    assert recovered.recovery_errors == []
    assert not (folder / "one.png.json").exists()
    assert recovered.trash_items()["items"] == []
    assert recovered.purge_trash(entry["id"])["state"] == "purged"


def test_permanent_delete_checks_all_digests_before_removing_any_file(tmp_path):
    library = ImageLibrary(tmp_path)
    entry = library.move_to_trash(sample(library)["id"])
    folder = library.trash / entry["id"]
    original = (folder / "one.png").read_bytes()
    (folder / "one.png.json").write_text("changed metadata")
    with pytest.raises(ValueError, match="changed"):
        library.purge_trash(entry["id"])
    assert (folder / "one.png").read_bytes() == original
    assert (folder / "one.png.json").read_text() == "changed metadata"
    assert json.loads((folder / "entry.json").read_text())["state"] == "trashed"


def test_permanent_delete_refuses_restored_tokens_and_redirected_files(tmp_path):
    library = ImageLibrary(tmp_path)
    item = sample(library)
    entry = library.move_to_trash(item["id"])
    library.restore(entry["id"])
    with pytest.raises(ValueError):
        library.purge_trash(entry["id"])
    assert library.file("one.png").exists()
    for value in ("../outside", item["id"], "one.png"):
        with pytest.raises(ValueError):
            library.purge_trash(value)
    entry = library.move_to_trash(item["id"])
    folder = library.trash / entry["id"]
    sidecar = folder / "one.png.json"
    sidecar.unlink()
    outside = tmp_path / "keep.txt"
    outside.write_text("outside data")
    sidecar.symlink_to(outside)
    with pytest.raises(ValueError):
        library.purge_trash(entry["id"])
    assert outside.read_text() == "outside data"
    assert (folder / "one.png").exists()


def test_thumbnail_is_small_cached_webp(tmp_path):
    from PIL import Image
    from server.image_library import ImageLibrary
    library = ImageLibrary(tmp_path)
    Image.new("RGBA", (2048, 1024), (10, 20, 30, 128)).save(tmp_path / "big.png")
    item = library.gallery()["items"][0]
    assert item["thumb_url"] == "/api/images/thumbs/big.png"
    thumb = library.thumbnail("big.png")
    with Image.open(thumb) as image:
        assert image.format == "WEBP" and image.size == (384, 192) and image.mode == "RGBA"
    assert library.thumbnail("big.png") == thumb
    assert [i["name"] for i in library.gallery()["items"]] == ["big.png"]


def test_trash_preview_only_for_trashed_items(tmp_path):
    library = ImageLibrary(tmp_path)
    item = sample(library)
    entry = library.move_to_trash(item["id"])
    path = library.trash_file(entry["id"])
    assert path.name == "one.png" and path.parent == tmp_path / ".frosty-trash" / entry["id"]
    thumb = library.trash_thumbnail(entry["id"])
    assert thumb.suffix == ".webp" and thumb.is_file()
    for token in ["../one.png", "0" * 32, "A" * 32]:
        with pytest.raises((OSError, ValueError)):
            library.trash_file(token)
    library.restore(entry["id"])
    with pytest.raises(FileNotFoundError):
        library.trash_file(entry["id"])


def test_permanent_delete_removes_cached_thumbnail(tmp_path):
    library = ImageLibrary(tmp_path)
    item = sample(library)
    thumb = library.thumbnail("one.png")
    entry = library.move_to_trash(item["id"])
    assert library.trash_thumbnail(entry["id"]) == thumb
    library.purge_trash(entry["id"])
    assert not thumb.exists()
    assert not (tmp_path / ".frosty-trash" / entry["id"] / "one.png").exists()


def test_thumbnails_of_images_deleted_outside_studio_are_dropped(tmp_path):
    library = ImageLibrary(tmp_path)
    sample(library, "kept.png")
    gone = sample(library, "gone.png")
    trashed = sample(library, "trashed.png")
    trashed_gone = sample(library, "trashed-gone.png")
    thumbs = {name: library.thumbnail(name) for name in ["kept.png", "gone.png", "trashed.png", "trashed-gone.png"]}
    entry = library.move_to_trash(trashed["id"])
    entry_gone = library.move_to_trash(trashed_gone["id"])
    # Deleted in Finder: one from the output folder, one from inside Trash.
    (tmp_path / "gone.png").unlink()
    (tmp_path / ".frosty-trash" / entry_gone["id"] / "trashed-gone.png").unlink()
    assert gone["name"] not in [item["name"] for item in library.gallery()["items"]]
    assert thumbs["kept.png"].exists() and thumbs["trashed.png"].exists()
    assert not thumbs["gone.png"].exists() and not thumbs["trashed-gone.png"].exists()
    assert library.trash_thumbnail(entry["id"]) == thumbs["trashed.png"]


def test_trash_entry_whose_image_was_deleted_by_hand_leaves_trash(tmp_path):
    library = ImageLibrary(tmp_path)
    kept = library.move_to_trash(sample(library, "kept.png")["id"])
    gone_item = sample(library, "gone.png")
    thumb = library.thumbnail("gone.png")
    gone = library.move_to_trash(gone_item["id"])
    folder = tmp_path / ".frosty-trash" / gone["id"]
    (folder / "gone.png").unlink()
    assert [item["id"] for item in library.trash_items()["items"]] == [kept["id"]]
    assert library.gallery()["trash_count"] == 1
    assert not (folder / "gone.png.json").exists() and not thumb.exists()
    assert json.loads((folder / "entry.json").read_text())["state"] == "purged"
    assert library.restore(kept["id"])["state"] == "restored"


def test_settings_of_images_deleted_from_output_folder_are_dropped(tmp_path):
    library = ImageLibrary(tmp_path)
    for name in ["kept.png", "gone.png", "gone-too.png"]:
        sample(library, name)
    trashed = library.move_to_trash(sample(library, "trashed.png")["id"])
    others = {"notes.json": '{"prompt": "x", "seed": 1}', "other.png.json": '{"mine": true}',
              "list.png.json": "[]", "broken.png.json": "{"}
    for name, text in others.items():
        (tmp_path / name).write_text(text)
    (tmp_path / "gone.png").unlink()
    library.gallery()
    assert not (tmp_path / "gone.png.json").exists()
    (tmp_path / "gone-too.png").unlink()
    library.trash_items()
    assert not (tmp_path / "gone-too.png.json").exists()
    assert (tmp_path / "kept.png.json").exists()
    assert {name: (tmp_path / name).read_text() for name in others} == others
    assert library.restore(trashed["id"])["state"] == "restored"
    assert (tmp_path / "trashed.png.json").exists()


def test_settings_of_an_interrupted_restore_are_kept(tmp_path):
    library = ImageLibrary(tmp_path)
    entry = library.move_to_trash(sample(library)["id"])
    folder = tmp_path / ".frosty-trash" / entry["id"]
    # The sidecar moves first; the app stopped before the image followed.
    (folder / "entry.json").write_text(json.dumps(dict(entry, state="restoring")))
    (folder / "one.png.json").rename(tmp_path / "one.png.json")
    library.gallery()
    library.trash_items()
    assert (tmp_path / "one.png.json").exists()
    assert library.restore(entry["id"])["state"] == "restored"
