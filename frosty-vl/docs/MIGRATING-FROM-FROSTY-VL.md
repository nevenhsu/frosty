# Moving from frosty-vl to frosty

**English** · [繁體中文](MIGRATING-FROM-FROSTY-VL.zh-TW.md) · [简体中文](MIGRATING-FROM-FROSTY-VL.zh-CN.md)

[Overview](../../README.md) · [macOS Turbo setup](MACOS-TURBO-SETUP.md)

Frosty Studio moved from the `frosty-vl` repository to
[`frosty`](https://github.com/nevenhsu/frosty). The new repository **is** the
install folder: it holds the launchers, the code in `frosty-vl/`, and (once set up)
`comfyui/` and `qwen21-downloads/`.

Your models (~19 GB) and ComfyUI only need to be **moved**, not downloaded again.
Setup finds them by folder name, so two folders have to be moved and renamed by
hand before you run it.

## Before and after

```text
Before                                  After
<your folder>/                          <your folder>/
├── ComfyUI/                            └── frosty/                  ← the new repository
├── frosty-vl/          ← old repo          ├── Frosty Setup.app
├── qwen21-downloads/                       ├── Frosty Studio.app    ← made by setup
└── start-comfyui-qwen21.command            ├── frosty-vl/           ← code
                                            ├── comfyui/             ← was ComfyUI/ (lowercase now)
                                            └── qwen21-downloads/    ← moved as it is
```

## Commands (copy and paste)

First close the Terminal window that runs Frosty Studio, if it's open. Then
paste this into Terminal. Change the first line to the folder that holds your
`ComfyUI`, `frosty-vl` and `qwen21-downloads` folders.

```bash
cd ~/AI   # ← the folder that holds ComfyUI, frosty-vl and qwen21-downloads

# 1. Get the new repository next to the old one (its git remote is already the new home).
git clone https://github.com/nevenhsu/frosty.git frosty

# 2. Move the big folders in. ComfyUI/ becomes comfyui/ (lowercase). Nothing is downloaded.
mv ComfyUI frosty/comfyui
mv qwen21-downloads frosty/qwen21-downloads

# 3. Bring over local files that git doesn't track: Python environments, .env, video outputs,
#    licensed direction files. Only the ones you have are moved.
for p in .venv-comfy .venv-mcp .env outputs; do
  [ -e "frosty-vl/$p" ] && mv "frosty-vl/$p" "frosty/frosty-vl/$p"
done
for d in server/data comfyui/data; do
  [ -d "frosty-vl/$d" ] && rsync -a --ignore-existing "frosty-vl/$d/" "frosty/frosty-vl/$d/"
done

# 4. Retire the old launchers (they go to the Trash).
mv start-comfyui-qwen21.command* start-frosty-qwen21.command "Frosty Studio.app" ~/.Trash/ 2>/dev/null

# 5. Run setup: it verifies the models and reuses ComfyUI, then adds Frosty Studio.app.
open "frosty/Frosty Setup.app"
```

## Check, then remove the old folder

Setup's Terminal window should show:

- `Verified; skipping download.` for every model,
- `Existing ComfyUI installation found; reusing its source, environment and settings.`,
- `Setup complete.`, and `Frosty Studio.app` appears in `frosty/`.

Double-click `frosty/Frosty Studio.app` and open the Gallery: your images and
Trash moved along with `comfyui/output/Qwen21`.

When everything works, move the old `frosty-vl` folder to the Trash. If you had
your own commits or edits there, copy them over first: `frosty-vl/` inside the new
repository holds the same code.

## If you keep your own fork

The new clone's `origin` is `https://github.com/nevenhsu/frosty.git`. To push to
your own copy instead, change it:

```bash
cd ~/AI/frosty
git remote set-url origin <your fork's URL>
```

## Notes

- **Don't rename `frosty-vl/` inside the new repository.** Setup and the launchers
  look for it by name.
- **Another location for the models?** `FVL_QWEN21_MODEL_DIR` and `FVL_COMFYUI_DIR`
  still work; see [macOS Turbo setup](MACOS-TURBO-SETUP.md).
- **Skipped step 2?** Setup notices the old folders next to `frosty/` and stops
  before creating or downloading anything. Move them as above and run it again.
