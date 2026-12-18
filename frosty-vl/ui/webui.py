#!/usr/bin/env python3
"""Frosty Studio — browser UI and proxy for the local image engine.

Serves the Image workspace, its gallery and Trash, and proxies job APIs to the
configured image engine.

    python3 ui/webui.py
    # http://localhost:8890

Env: FVL_BASE, FVL_UI_HOST, FVL_UI_PORT, FVL_ENGINES_FILE.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

FVL_BASE = (os.environ.get("FVL_BASE") or "http://127.0.0.1:8899").rstrip("/")
UI_HOST = os.environ.get("FVL_UI_HOST") or "127.0.0.1"
UI_PORT = int(os.environ.get("FVL_UI_PORT") or "8890")


def _load_engines():
    config_path = os.environ.get("FVL_ENGINES_FILE")
    data = None
    if config_path:
        try:
            data = json.loads(Path(config_path).expanduser().read_text(encoding="utf-8"))
        except Exception as exc:
            print("engine config could not be read: %s" % exc, flush=True)
    if not isinstance(data, dict):
        data = {
            "default": "current",
            "engines": [{
                "id": "current",
                "label": "Current engine",
                "base": FVL_BASE,
                "description": "The currently configured image engine.",
                "capabilities": ["text_to_image"],
                "controls": {},
            }],
        }
    engines = []
    seen = set()
    for raw in data.get("engines") or []:
        if not isinstance(raw, dict):
            continue
        engine_id = str(raw.get("id") or "").strip()
        base = str(raw.get("base") or "").rstrip("/")
        if not re.fullmatch(r"[a-zA-Z0-9_.-]{1,64}", engine_id) or not base.startswith(("http://", "https://")):
            continue
        if engine_id in seen:
            continue
        seen.add(engine_id)
        engines.append({
            "id": engine_id,
            "label": str(raw.get("label") or engine_id),
            "base": base,
            "description": str(raw.get("description") or "Image generation engine"),
            "capabilities": [str(value) for value in (raw.get("capabilities") or [])],
            "controls": raw.get("controls") if isinstance(raw.get("controls"), dict) else {},
        })
    if not engines:
        raise RuntimeError("engine configuration contains no usable engines")
    default_id = str(data.get("default") or "")
    if default_id not in seen:
        default_id = engines[0]["id"]
    return default_id, engines


DEFAULT_ENGINE_ID, ENGINES = _load_engines()
ENGINES_BY_ID = {engine["id"]: engine for engine in ENGINES}


def _image_engine():
    default = ENGINES_BY_ID[DEFAULT_ENGINE_ID]
    if "text_to_image" in default["capabilities"]:
        return default
    return next((item for item in ENGINES if "text_to_image" in item["capabilities"]), None)


_MEMORY_CACHE = {"at": 0.0, "value": None}


def _system_memory():
    """Used and total unified memory, for the Studio's memory gauge (cached 2 s)."""
    now = time.monotonic()
    if now - _MEMORY_CACHE["at"] < 2:
        return _MEMORY_CACHE["value"]
    value = None
    try:
        if sys.platform == "darwin":
            total = int(subprocess.run(["sysctl", "-n", "hw.memsize"], capture_output=True, text=True, timeout=2).stdout)
            text = subprocess.run(["vm_stat"], capture_output=True, text=True, timeout=2).stdout
            page = int(re.search(r"page size of (\d+) bytes", text)[1])
            pages = {key.strip().lower(): int(number) for key, number in re.findall(r"^([^:\n]+):\s+(\d+)\.", text, re.M)}
            used = (pages.get("pages active", 0) + pages.get("pages wired down", 0)
                    + pages.get("pages occupied by compressor", 0)) * page
            value = dict(ok=True, total_bytes=total, used_bytes=min(used, total))
        else:
            info = dict(re.findall(r"^(\w+):\s+(\d+) kB", Path("/proc/meminfo").read_text(), re.M))
            total, available = int(info["MemTotal"]) * 1024, int(info["MemAvailable"]) * 1024
            value = dict(ok=True, total_bytes=total, used_bytes=total - available)
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
        value = None
    _MEMORY_CACHE.update(at=now, value=value)
    return value


def _public_engine(engine, health=None):
    result = {key: engine[key] for key in ("id", "label", "description", "capabilities", "controls")}
    result["health"] = health or {"ready": False, "status": "unreachable"}
    return result


def http_json(method, path, payload=None, timeout=30, base=None):
    data = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(
        (base or FVL_BASE) + path, data=data, method=method, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.status, response.read()


def http_bytes(path, timeout=120, base=None):
    with urllib.request.urlopen((base or FVL_BASE) + path, timeout=timeout) as response:
        return response.status, response.headers.get("Content-Type", "application/octet-stream"), response.read()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, body, content_type="application/json"):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_media_file(self, path, content_type):
        """Stream a local file with byte ranges without loading it into RAM."""
        total = path.stat().st_size
        start, end, code = 0, max(0, total - 1), 200
        header = self.headers.get("Range", "")
        match = re.match(r"bytes=(\d*)-(\d*)$", header)
        if match and total:
            left, right = match.groups()
            if left:
                start = int(left)
                end = min(int(right), total - 1) if right else total - 1
            elif right:
                start = max(0, total - int(right))
            if start >= total or end < start:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */%d" % total)
                self.end_headers()
                return
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Content-Disposition", 'inline; filename="%s"' % path.name.replace('"', ""))
        if code == 206:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, total))
        self.send_header("Cache-Control", "private, max-age=3600")
        self.end_headers()
        remaining = end - start + 1
        with path.open("rb") as media:
            media.seek(start)
            while remaining:
                chunk = media.read(min(1024 * 1024, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)

    def _read_json(self, limit=36_000_000):
        length = int(self.headers.get("Content-Length", "0"))
        if length < 0 or length > limit:
            raise ValueError("request is too large")
        return json.loads(self.rfile.read(length) or b"{}")

    def _image_proxy(self, method, path, payload=None):
        engine = _image_engine()
        if engine is None:
            return self._send(404, json.dumps({"detail": "No image engine is configured"}))
        try:
            status, raw = http_json(method, path, payload, timeout=15, base=engine["base"])
            return self._send(status, raw)
        except urllib.error.HTTPError as exc:
            return self._send(exc.code, exc.read(12000))
        except Exception as exc:
            return self._send(502, json.dumps({"detail": "Image engine unavailable: " + str(exc)}))

    def _image_file(self, name, route="/files/"):
        engine = _image_engine()
        if not engine:
            return self._send(404, "No image engine", "text/plain")
        if not name or any(char in name for char in "/\\:\x00"):
            return self._send(404, "Image not found", "text/plain")
        try:
            status, content_type, data = http_bytes(route + quote(name, safe=""), timeout=30, base=engine["base"])
            return self._send(status, data, content_type)
        except urllib.error.HTTPError as exc:
            return self._send(exc.code, exc.read(12000))
        except Exception:
            return self._send(502, "Image engine unavailable", "text/plain")

    def do_GET(self):
        parsed_path = urlparse(self.path)
        if parsed_path.path == "/api/system/memory":
            memory = _system_memory()
            return self._send(200 if memory else 404, json.dumps(memory or dict(ok=False)))
        if parsed_path.path in ("/", "/image", "/image/gallery"):
            if _image_engine() is None:
                return self._send(404, "No image engine is configured.", "text/plain")
            return self._send(200, Path(__file__).with_name("image_studio.html").read_bytes(), "text/html; charset=utf-8")
        if parsed_path.path in ("/api/images/health", "/api/images/gallery", "/api/images/gallery/trash"):
            return self._image_proxy("GET", parsed_path.path.removeprefix("/api/images"))
        if parsed_path.path.startswith("/api/images/files/"):
            return self._image_file(unquote(parsed_path.path.removeprefix("/api/images/files/")))
        trash_match = re.fullmatch(r"/api/images/gallery/trash/([a-f0-9]{32})/(file|thumb)", parsed_path.path)
        if trash_match:
            return self._image_file(trash_match[2], "/gallery/trash/%s/" % trash_match[1])
        if parsed_path.path.startswith("/api/images/thumbs/"):
            return self._image_file(unquote(parsed_path.path.removeprefix("/api/images/thumbs/")), "/thumbs/")
        if parsed_path.path in ("/image_studio.js", "/image_studio_i18n.js", "/image_studio.css", "/studio_theme.css", "/ui_select.js", "/ui_tooltip.js"):
            kind = "text/javascript" if parsed_path.path.endswith(".js") else "text/css"
            return self._send(200, Path(__file__).with_name(parsed_path.path[1:]).read_bytes(), kind + "; charset=utf-8")
        if parsed_path.path == "/image/dev/ui":
            # Hidden dev page: every control in every state, for UI/UX checks. Not linked from the app.
            return self._send(200, Path(__file__).with_name("ui_kit.html").read_bytes(), "text/html; charset=utf-8")
        intro_match = re.fullmatch(r"/intro/([a-z0-9_]+)\.webp", parsed_path.path)
        if intro_match:
            intro_file = Path(__file__).with_name("intro") / (intro_match[1] + ".webp")
            if not intro_file.is_file():
                return self._send(404, b'{"error":"not found"}')
            return self._send_media_file(intro_file, "image/webp")
        if re.fullmatch(r"/api/images/jobs/img_[a-f0-9]{24}", parsed_path.path):
            return self._image_proxy("GET", parsed_path.path.removeprefix("/api/images"))
        if parsed_path.path == "/api/engines":
            engines = []
            for engine in ENGINES:
                try:
                    status, raw = http_json("GET", "/health", timeout=2, base=engine["base"])
                    health = json.loads(raw)
                    health["reachable"] = status == 200
                except Exception as exc:
                    health = {"ready": False, "reachable": False, "status": "unreachable", "error": str(exc)}
                engines.append(_public_engine(engine, health))
            return self._send(200, json.dumps({
                "ok": True, "default": DEFAULT_ENGINE_ID, "engines": engines,
            }))
        return self._send(404, "not found", "text/plain")

    def do_POST(self):
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host"):
            return self._send(403, json.dumps({"detail": "Cross-origin writes are not accepted"}))
        path = urlparse(self.path).path
        if path in {"/api/images/jobs", "/api/images/upscale", "/api/images/enhance", "/api/images/gallery/trash", "/api/images/gallery/restore", "/api/images/gallery/purge", "/api/images/gallery/reveal"} or re.fullmatch(r"/api/images/jobs/img_[a-f0-9]{24}/cancel", path):
            try:
                payload = self._read_json()
                if not isinstance(payload, dict):
                    raise ValueError("expected a JSON object")
            except Exception as exc:
                return self._send(400, json.dumps({"detail": str(exc)}))
            return self._image_proxy("POST", path.removeprefix("/api/images"), payload)
        return self._send(404, "not found", "text/plain")


def main():
    server = ThreadingHTTPServer((UI_HOST, UI_PORT), Handler)
    print("Frosty Studio  ->  http://localhost:%d" % UI_PORT)
    print("proxying to %s   (Ctrl-C to stop)" % FVL_BASE)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")


if __name__ == "__main__":
    main()
