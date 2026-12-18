# Qwen Image 2.1 Turbo on Apple Silicon

This guide adds the pinned Viggle Qwen Image 2.1 v0.3 Turbo LoRA to the
portable ComfyUI setup. It is intended for an existing Apple Silicon install,
including the selected M1 Pro 16 GB machine. The setup keeps the base Qwen
Image 2.1 files and the Turbo LoRA in the same model directory:

```text
<install root>/qwen21-downloads/models/
├── diffusion_models/qwen-image-2.1-Q4_K_M.gguf
├── text_encoders/qwen3vl_8b_int8_convrot.safetensors
├── diffusion_models/seedvr2_3b_int8_convrot.safetensors   (Upscale ×2)
├── vae/qwen_image_2.1_vae_bf16.safetensors
├── vae/seedvr2_ema_vae_fp16.safetensors                   (Upscale ×2)
├── loras/Qwen-Image-2.1-viggle-turbo-v0.3-6step-lora-r128.safetensors
└── loras/Q2.1_Quality_lora.safetensors                      (Realistic texture)
```

The LoRA is downloaded from the pinned Hugging Face revision
`009a44a895ef85f7e643c80fdca9543795248867`, verified at 679,604,800 bytes with
SHA-256 `0c98591700346f9777051d4e6fa29aa94519abec0d85b1f1f672a2a3db8c94b3`,
and resumed through its `.part` file when interrupted. The three base files
retain their existing filenames and checksums. Model files are not included in
the repository.

## Install or verify

Run the base setup when you only want the existing three-model profile:

```bash
/bin/bash ./setup-qwen21-macos.command --base
```

Turbo is the default setup profile. Run it to install the workflow, node bundle, and LoRA:

```bash
/bin/bash ./setup-qwen21-macos.command
```

After setup, the checks below do not install packages, download files, or start
services:

```bash
/bin/bash ./setup-qwen21-macos.command --base --check-only
/bin/bash ./setup-qwen21-macos.command --turbo --check-only
```

Turbo check-only mode verifies all three base files, the LoRA, ComfyUI-GGUF,
the versioned `frosty_viggle_turbo_v021` bundle, the adapter environment, and
the selected adapter config. It does not create the download directory or a
setup lock.

## Start a profile

Turbo is the default and opens Frosty Image Studio:

```bash
./start-frosty-qwen21
```

Return to the original workflow with:

```bash
./start-frosty-qwen21 --base
```

The equivalent direct adapter command is `./scripts/start-comfy-image.sh`.
All four setup/start scripts default to Turbo. Set `FVL_QWEN21_PROFILE=base`
for a base default; an explicit `--base` or `--turbo` flag takes precedence. The
launchers select `config/comfyui-image.json` and
`config/comfyui-image-engines.json` for base, and the corresponding
`comfyui-image-turbo` files for Turbo. Set `FVL_COMFY_IMAGE_CONFIG` or
`FVL_ENGINES_FILE` to use a private config explicitly.

Every Image workspace uses the selected Turbo profile: create/edit automatically,
transparent images, subject extraction, mask editing, and annotation editing.
They route through the Turbo text-to-image, edit, or masked API graph.

The raw ComfyUI API and Frosty adapter stay on loopback (`8188` and `8899`);
Studio is at `http://127.0.0.1:8890/image`. Existing processes are inspected
for profile compatibility and are never silently replaced. A running adapter
with a different health `profile` stops startup with an actionable error.

## Paths and capacity

The default install root is the repository root (the folder above `frosty-vl/`). Override it and the
two runtime directories when needed:

```bash
FVL_QWEN21_HOME=/Volumes/Models/frosty \
FVL_COMFYUI_DIR=/Volumes/Models/frosty/ComfyUI \
FVL_QWEN21_MODEL_DIR=/Volumes/Models/frosty/qwen21-downloads/models \
  ./start-frosty-qwen21 --turbo
```

`FVL_MODEL_DIR` is accepted as an alias for the model directory for scripted
environments. The setup forwards the selected ComfyUI and model paths to the
copied launcher and writes `loras: loras` to every generated extra-model-paths
YAML file.

Turbo opens at 512 × 512 for text-to-image; edit workflows use reference-derived
aspect ratios with a default detail resolution of 512. Turbo uses six sampling
steps by default. Steps accept positive integer counts without an application ceiling or whitelist.
The default and recommendation remain six steps.
The installed ComfyUI encoder has 16 image slots: edit accepts 16 references,
and masked edit accepts 15 references plus a mask. The Turbo model is primarily
trained/evaluated for 1–3 references; 4–16 describes wiring capacity, not a quality guarantee.
CFG is fixed at `1`; negative prompts are disabled for the Turbo sampler. The selected
M1 Pro 16 GB target is supported as an installation target, but 16 GB is not a
qualified VRAM fit guarantee for every resolution or reference workload. This
guide makes no five-times speed promise; verify a small consumer-path image on
the target machine before relying on Turbo for a workload.

## Realistic texture (Quality LoRA)

The Turbo profile also downloads the Mayradai Qwen-Image 2.1 Quality LoRA
(117,487,296 bytes, SHA-256
`f057cb05c9c16e6370d860e5ced8db4f920bd4b6d86435c51b3e3ec92d966dd4`) from
`Mayradai/Qwen2.1_quality_lora` at revision
`698288b45ee689cc37aa207f1b562e6df431753b`. Like the base model it is under the
Qwen Research License: research and evaluation only, no commercial use.

Studio's **Realistic texture** slider (Advanced, 0–1.5, default 1.00; 0 = Off)
sets its strength after the Turbo LoRA in text-to-image, edit and masked graphs.
It adds skin, material and food detail; it can also change small content such as
accessories, so set it to Off when an image must stay closest to the plain Turbo
result. At 0, or when the file is missing, the adapter removes the node from the
graph and Studio disables the slider.
On an M1 Pro 16 GB at 512 px, it changed render time by under 2 %.

## Upscale ×2 (SeedVR2)

The Turbo profile also downloads SeedVR2 3B INT8 (3,458,259,704 bytes, SHA-256
`c3dec8bcc5916843a8a858572970597462e1f2dc598d6dfd818f6cd40f53a157`) and its VAE
(501,324,814 bytes, SHA-256
`20678548f420d98d26f11442d3528f8b8c94e57ee046ef93dbb7633da8612ca1`) from
`Comfy-Org/SeedVR2` at revision `a31b4bb015e3c4c5e0f518cfbe071c808e3929ce`.
The base profile has no upscale.

In the Studio, choose the **Upscale ×2** workspace and add one image (upload or
from the gallery), or press **Upscale ×2** on any result or gallery card. No
prompt is used. Sources are limited to 1024 × 1024 pixels. The run is two
ComfyUI prompts, encode + sample and then a CPU decode, so the 3B model and the
VAE decode never share memory; only the SeedVR2 VAE runs on the CPU, and Qwen
renders keep the GPU VAE. Measured on an M1 Pro 16 GB: 512 → 1024 in about 2
minutes, 1024 → 2048 in about 7.5 minutes, with free memory staying above 29 %.
For comparison, the same 512 source run as a single ComfyUI prompt with the
SeedVR2 VAE on the GPU failed twice with an MPS out-of-memory error (once in the
encode, once in the decode), as free memory fell to 2–3 % and swap reached about
13 GB. The two-prompt run of that source finished in about 120 seconds, with
free memory at least 30 % and swap peaking near 4.5 GB, about 2 GB of which
was already in use before the run.
The result is saved as a new gallery image. SeedVR2 adds real detail but does
not repair broken text; re-render with another seed for that.

## Rerun on another Mac

For a Mac that already has the three verified Qwen Image 2.1 files and a
ComfyUI installation, use these two commands from the checkout:

```bash
/bin/bash ./setup-qwen21-macos.command
./start-frosty-qwen21
```

The default Turbo rerun verifies the existing model files and reuses a
compatible ComfyUI source, `.venv`, settings, and model-path configuration. If
the base files are already present, the only model downloads are the missing
Turbo LoRA, the two SeedVR2 upscale files and the Quality LoRA (about 4.1 GB). Existing model files that fail size or SHA-256 verification stop the
rerun before any replacement or network request; inspect the file and rerun
after correcting it. A valid model symlink is verified through its target.

### Upgrading from Turbo v0.2.1

Setup never deletes files. After a rerun moves an install from v0.2.1 to v0.3,
these leftovers are no longer used:

- `qwen21-downloads/models/loras/Qwen-Image-2.1-viggle-turbo-v0.2.1-*.safetensors`
  (680 MB for r128)
- `qwen21-downloads/node-backups/`: previous Turbo node bundles
- `start-comfyui-qwen21.command.backup.*` in the install root: previous launchers

Once `./start-frosty-qwen21` renders an image, you can move them to the Trash
from the install root (the repository root by default):

```bash
/bin/bash -c 'mkdir -p ~/.Trash/frosty-v021 && mv qwen21-downloads/models/loras/Qwen-Image-2.1-viggle-turbo-v0.2.1-* qwen21-downloads/node-backups start-comfyui-qwen21.command.backup.* ~/.Trash/frosty-v021/'
```

`mv` reports any item that does not exist and moves the rest. Keep files you
added yourself; this list covers only what setup downloaded or backed up.

Compatibility is based on the installed ComfyUI source and its actual Qwen
Image 2.1 node preflight, including the GGUF loader and the Turbo nodes. An
older or incompatible runtime stops with its files unchanged. Setup does not
force a checkout, reset an existing ComfyUI tree, recreate its environment, or
promise compatibility with every ComfyUI version.

The Turbo edit workflows use the encoder capacity of sixteen ordered references
(fifteen plus one mask for masked editing). The loader uses ComfyUI file validation
and sends each image to its own Qwen image slot. Viggle trained on one to three
references; quality with more references is unmeasured. Capacity does not establish
a memory fit or edit-quality guarantee.

The exact 5-, 6-, and 7-step raw schedules are upstream examples. Other counts
are generated by this integration: eight or more subdivide the high-noise region
while retaining the four low-noise anchors; one to four resample the six-step
schedule. Their quality is unvalidated, and more steps do not guarantee a better
image. Nine steps here use ordinary Turbo sampling; this is not the separate
base-model-tail mode introduced with upstream v0.3. The installed weights remain
the pinned v0.3 adapter. See [upstream sampling guidance](https://huggingface.co/Viggle/Qwen-Image-2.1-viggle-turbo#rules-that-matter).

Completed photos save per-image generation `seconds` in their PNG JSON sidecar.
Gallery shows this value after size and seed. The first variation includes model
loading and input preparation; later variations record their own elapsed time.
Existing photos without recorded seconds omit this field in Gallery.

Studio subscribes to ComfyUI execution events for the current image job. Loading,
encoding and decoding show an animated waiting bar; sampler callbacks show the
actual step count and percentage. If live events are unavailable, rendering still
finishes through history polling, without inventing a step count.
Cancel removes the queued prompt or sends a targeted interrupt for the running
prompt. Studio keeps showing Cancelling until ComfyUI confirms that prompt is no
longer queued or running. An active tensor operation may still need to reach its
next interrupt checkpoint. The verified targeted API requires ComfyUI 0.37 or
newer; an older or unrecognized server never receives a global interrupt.

## Local verification

On 2026-10-01, the M1 Pro 16 GB installation completed a 512 × 512 six-step
text-to-image job through Studio in about 157 seconds, including model loading.
A three-reference edit (the same generated test image supplied three times)
completed at the earlier 384-detail default in about 235 seconds. After relaxing
steps and setting the UI default to 512, launching `./start-frosty-qwen21` without
flags completed a 512 × 512 seven-step job in about 173 seconds. Saved PNGs,
sidecars, Studio downloads, and private listeners were checked.

Every Image workspace routes to a Turbo graph and has a regression check.
Transparent output, subject extraction, masked editing, and annotation editing
have not each received a real model-quality test. Ten-reference loading and graph
validation pass; only three references have been exercised in a real edit.
The 16 GB runs used swap, so these results do not qualify larger workloads.
