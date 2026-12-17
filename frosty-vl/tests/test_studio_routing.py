import importlib.util
import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest


@pytest.fixture
def studio(monkeypatch):
    spec = importlib.util.spec_from_file_location("routing_webui", Path(__file__).resolve().parents[1] / "ui/webui.py")
    ui = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ui)
    engines = [{"id": "image", "base": "http://127.0.0.1:19002", "capabilities": ["text_to_image"]}]
    monkeypatch.setattr(ui, "ENGINES", engines)
    monkeypatch.setattr(ui, "ENGINES_BY_ID", {item["id"]: item for item in engines})
    monkeypatch.setattr(ui, "DEFAULT_ENGINE_ID", "image")
    calls = []
    def upstream(method, path, payload=None, timeout=None, base=None):
        calls.append((method, path, payload, base))
        return 200, json.dumps({"ready": True, "ok": True, "items": []}).encode()
    monkeypatch.setattr(ui, "http_json", upstream)
    server = ThreadingHTTPServer(("127.0.0.1", 0), ui.Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield ui, "http://127.0.0.1:" + str(server.server_port), calls
    server.shutdown()
    server.server_close()
    thread.join()


def test_image_routes_and_proxy(studio):
    _, base, calls = studio
    for route in ("/", "/image", "/image/gallery"):
        assert b"workflow-list" in urllib.request.urlopen(base + route).read()
    for removed in ("/video", "/api/workspaces", "/api/videos/jobs"):
        with pytest.raises(urllib.error.HTTPError) as error:
            urllib.request.urlopen(base + removed)
        assert error.value.code == 404
    urllib.request.urlopen(base + "/api/images/health").read()
    assert calls[-1] == ("GET", "/health", None, "http://127.0.0.1:19002")
    urllib.request.urlopen(base + "/api/images/gallery").read()
    assert calls[-1][1] == "/gallery"


@pytest.mark.parametrize("route", ["trash", "purge"])
def test_library_post_proxy_and_origin_check(studio, route):
    _, base, calls = studio
    body = json.dumps({"ids": ["image_" + "a" * 32]}).encode()
    request = urllib.request.Request(base + "/api/images/gallery/" + route, data=body,
                                     headers={"Content-Type": "application/json", "Origin": base})
    assert urllib.request.urlopen(request).status == 200
    assert calls[-1][1] == "/gallery/" + route and calls[-1][3].endswith(":19002")
    request.add_header("Origin", "http://unrelated.invalid")
    with pytest.raises(urllib.error.HTTPError) as error:
        urllib.request.urlopen(request)
    assert error.value.code == 403


def test_missing_image_engine_is_explicit(studio, monkeypatch):
    ui, base, _ = studio
    other = {"id": "other", "base": "http://127.0.0.1:19001", "capabilities": []}
    monkeypatch.setattr(ui, "ENGINES", [other])
    monkeypatch.setattr(ui, "ENGINES_BY_ID", {"other": other})
    monkeypatch.setattr(ui, "DEFAULT_ENGINE_ID", "other")
    with pytest.raises(urllib.error.HTTPError) as error:
        urllib.request.urlopen(base + "/image")
    assert error.value.code == 404


def test_intro_demo_images_are_served(studio):
    _, base, _ = studio
    response = urllib.request.urlopen(base + "/intro/panda.webp")
    assert response.headers["Content-Type"] == "image/webp"
    assert response.read()[8:12] == b"WEBP"
    for bad in ("/intro/missing.webp", "/intro/..%2Fwebui.py"):
        with pytest.raises(urllib.error.HTTPError):
            urllib.request.urlopen(base + bad)


def test_hidden_ui_kit_page_is_served(studio):
    _, base, _ = studio
    response = urllib.request.urlopen(base + "/image/dev/ui")
    assert response.headers["Content-Type"].startswith("text/html")
    body = response.read().decode()
    assert "/image_studio.css" in body and 'name="robots" content="noindex"' in body
    assert "/image/dev/ui" not in Path(__file__).parents[1].joinpath("ui", "image_studio.html").read_text()
