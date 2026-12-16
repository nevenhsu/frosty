"""SeedVR2 upscale: two prompts, one progress bar, gallery or uploaded source."""
import base64
import io
import json
from pathlib import Path

import pytest
from PIL import Image

from server import comfy_image_serve as comfy


ROOT = Path(__file__).resolve().parents[1]


def png(size=(8, 6)):
    buffer = io.BytesIO()
    Image.new("RGB", size, (10, 20, 30)).save(buffer, format="PNG")
    return buffer.getvalue()


class FakeComfy:
    def __init__(self):
        self.prompts, self.frees, self.uploads = [], 0, []

    def upload(self, data, filename):
        self.uploads.append(filename)
        return {"name": filename}

    def free(self):
        self.frees += 1

    def prompt(self, workflow):
        self.prompts.append(workflow)
        return {"prompt_id": f"p{len(self.prompts)}"}

    def history(self, prompt_id):
        outputs = {"9": {"images": [{"filename": "up.png", "type": "temp"}]}} if prompt_id == "p2" else {"70": {}}
        return {prompt_id: {"status": {"status_str": "success", "completed": True}, "outputs": outputs}}

    def view(self, filename, subfolder="", output_type="output"):
        return png((16, 12))


def engine_with(tmp_path):
    config = comfy.load_config(ROOT / "config/comfyui-image-turbo.json")
    return comfy.ComfyImageEngine(config, client=FakeComfy(), output_dir=tmp_path)


def test_gallery_image_runs_encode_then_decode_with_shared_key(tmp_path):
    engine = engine_with(tmp_path)
    engine.library.publish(Image.open(io.BytesIO(png())), "image_src.png", {"prompt": "cup", "seed": 7})
    job = engine.submit_upscale(comfy.UpscaleRequest(name="image_src.png"))
    assert job["kind"] == "upscale" and job["total_steps"] == 100
    engine._run(engine.pending.get_nowait())
    done = engine.get(job["id"])
    assert done["status"] == "done" and done["completed_steps"] == 100
    encode, decode = engine.client.prompts
    assert encode["70"]["inputs"]["key"] == decode["71"]["inputs"]["key"] == job["id"][4:]
    assert encode["51"]["class_type"] == decode["51"]["class_type"] == "FrostyCPUVAELoader"
    assert engine.client.frees == 2
    output = done["outputs"][0]
    assert (output["width"], output["height"], output["seed"]) == (16, 12, 7)
    meta = json.loads((tmp_path / (output["name"] + ".json")).read_text())
    assert meta["mode"] == "upscale" and meta["upscale_source"] == "image_src.png" and meta["prompt"] == "cup"


def test_uploaded_image_and_size_limit(tmp_path):
    engine = engine_with(tmp_path)
    data = "data:image/png;base64," + base64.b64encode(png()).decode()
    assert engine.submit_upscale(comfy.UpscaleRequest(image_b64=data))["source"] == "upload"
    big = "data:image/png;base64," + base64.b64encode(png((1100, 1000))).decode()
    with pytest.raises(comfy.ComfyConfigError):
        engine.submit_upscale(comfy.UpscaleRequest(image_b64=big))
    with pytest.raises(ValueError):
        comfy.UpscaleRequest(name="a.png", image_b64=data)


def test_progress_is_one_monotonic_bar_across_both_prompts():
    encode = json.loads((ROOT / "workflows/seedvr2_upscale_encode_api.json").read_text())
    decode = json.loads((ROOT / "workflows/seedvr2_upscale_decode_api.json").read_text())
    def pct(event, workflow, stage):
        return comfy.upscale_updates({**event, "data": {**event["data"], "prompt_id": "p"}}, "p", workflow, stage)[0]["completed_steps"]
    values = [pct({"type": "progress", "data": {"node": "48", "value": 2, "max": 4}}, encode, 0),
              pct({"type": "progress", "data": {"node": "54", "value": 1, "max": 1}}, encode, 0),
              pct({"type": "executing", "data": {"node": "55"}}, decode, 1),
              pct({"type": "progress", "data": {"node": "55", "value": 4, "max": 4}}, decode, 1)]
    assert values == sorted(values) and values[0] == 19 and values[-1] == 96
    assert comfy.upscale_updates({"type": "progress", "data": {"prompt_id": "x", "node": "48"}}, "p", encode, 0) == []


def test_health_advertises_upscale(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    engine = engine_with(tmp_path)
    engine.client = None
    monkeypatch.setattr(comfy, "engine", engine)
    body = TestClient(comfy.app).get("/health").json()
    assert "upscale" in body["capabilities"] and body["controls"]["upscale"]["scale"] == 2
