"""SeedVR2 upscale helpers for 16 GB Apple Silicon.

On MPS the SeedVR2 VAE decode alone can exhaust unified memory, and the DiT
stays resident until a prompt ends.  Frosty therefore runs an upscale as two
prompts: encode + sample, then decode on the CPU after the DiT is released.
These nodes keep that split inside ComfyUI without changing global launch
flags (``--cpu-vae`` would also slow down every Qwen render).
"""
import os
import re

import torch

import comfy.sd
import comfy.utils
import folder_paths

_KEY = re.compile(r"^[a-z0-9_]{8,64}$")


def _stash_path(key):
    if not isinstance(key, str) or not _KEY.match(key):
        raise ValueError("Latent key must be 8-64 lowercase letters, digits or underscores")
    return os.path.join(folder_paths.get_temp_directory(), f"frosty_latent_{key}.pt")


class FrostyCPUVAELoader:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"vae_name": (folder_paths.get_filename_list("vae"),)}}

    RETURN_TYPES = ("VAE",)
    FUNCTION = "load"
    CATEGORY = "Frosty"

    def load(self, vae_name):
        sd, metadata = comfy.utils.load_torch_file(folder_paths.get_full_path_or_raise("vae", vae_name),
                                                   return_metadata=True)
        vae = comfy.sd.VAE(sd=sd, metadata=metadata, device=torch.device("cpu"))
        vae.throw_exception_if_invalid()
        return (vae,)


class FrostyStashLatent:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"samples": ("LATENT",), "key": ("STRING", {"default": ""})}}

    RETURN_TYPES = ()
    FUNCTION = "stash"
    OUTPUT_NODE = True
    CATEGORY = "Frosty"

    def stash(self, samples, key):
        path = _stash_path(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = {k: v.detach().cpu().contiguous() if torch.is_tensor(v) else v for k, v in samples.items()}
        temporary = path + ".partial"
        torch.save(data, temporary)
        os.replace(temporary, path)
        return {"ui": {"frosty_latent": [key]}}


class FrostyLoadStashedLatent:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"key": ("STRING", {"default": ""})}}

    RETURN_TYPES = ("LATENT",)
    FUNCTION = "load"
    CATEGORY = "Frosty"

    @classmethod
    def IS_CHANGED(cls, key):
        return key

    def load(self, key):
        path = _stash_path(key)
        if not os.path.isfile(path):
            raise FileNotFoundError("The upscale latent is missing; run the upscale again")
        samples = torch.load(path, map_location="cpu", weights_only=True)
        os.remove(path)
        return (samples,)
