# 从 frosty-vl 迁移到 frosty

[English](MIGRATING-FROM-FROSTY-VL.md) · [繁體中文](MIGRATING-FROM-FROSTY-VL.zh-TW.md) · **简体中文**

[项目总览](../../README.zh-CN.md) · [macOS Turbo 安装指南](MACOS-TURBO-SETUP.md)

Frosty Studio 已经从 `frosty-vl` 仓库迁移到 [`frosty`](https://github.com/nevenhsu/frosty)。
新的仓库**本身就是安装文件夹**：里面放启动器、代码（`frosty-vl/`），安装后还有
`comfyui/` 和 `qwen21-downloads/`。

模型（约 19 GB）和 ComfyUI 只需要**移动过去**，不用重新下载。setup 是按文件夹名称找它们的，
所以运行 setup 前，要先手动移动并重命名两个文件夹。

## 迁移前后

```text
迁移前                                   迁移后
<你的文件夹>/                            <你的文件夹>/
├── ComfyUI/                            └── frosty/                  ← 新的仓库
├── frosty-vl/          ← 旧仓库            ├── Frosty Setup.app
├── qwen21-downloads/                       ├── Frosty Studio.app    ← setup 生成
└── start-comfyui-qwen21.command            ├── frosty-vl/           ← 代码
                                            ├── comfyui/             ← 原来的 ComfyUI/（改为小写）
                                            └── qwen21-downloads/    ← 原样移入
```

## 命令（复制粘贴即可）

如果 Frosty Studio 正在运行，先关闭它的终端窗口。然后把下面整段粘贴到“终端”。
第一行请改成存放 `ComfyUI`、`frosty-vl`、`qwen21-downloads` 的那个文件夹。

```bash
cd ~/AI   # ← 存放 ComfyUI、frosty-vl、qwen21-downloads 的文件夹

# 1. 在旧文件夹旁边下载新的仓库（它的 git remote 已经是新家）。
git clone https://github.com/nevenhsu/frosty.git frosty

# 2. 把大文件夹移进去。ComfyUI/ 重命名为 comfyui/（小写）。不会下载任何东西。
mv ComfyUI frosty/comfyui
mv qwen21-downloads frosty/qwen21-downloads

# 3. 移过 git 没有跟踪的本地文件：Python 环境、.env、视频输出、授权的方向文件。
#    只会移动你有的。
for p in .venv-comfy .venv-mcp .env outputs; do
  [ -e "frosty-vl/$p" ] && mv "frosty-vl/$p" "frosty/frosty-vl/$p"
done
for d in server/data comfyui/data; do
  [ -d "frosty-vl/$d" ] && rsync -a --ignore-existing "frosty-vl/$d/" "frosty/frosty-vl/$d/"
done

# 4. 旧的启动器移到废纸篓。
mv start-comfyui-qwen21.command* start-frosty-qwen21.command "Frosty Studio.app" ~/.Trash/ 2>/dev/null

# 5. 运行 setup：它会校验模型、沿用 ComfyUI，然后添加 Frosty Studio.app。
open "frosty/Frosty Setup.app"
```

## 确认后，再删除旧文件夹

setup 的终端窗口应该会显示：

- 每个模型都是 `Verified; skipping download.`
- `Existing ComfyUI installation found; reusing its source, environment and settings.`
- `Setup complete.`，并且 `frosty/` 里出现 `Frosty Studio.app`。

双击 `frosty/Frosty Studio.app`，打开 Gallery：你的图片和废纸篓都随
`comfyui/output/Qwen21` 一起迁移过来了。

确认一切正常后，再把旧的 `frosty-vl` 文件夹移到废纸篓。如果你在那里有自己的 commit
或修改，先复制过来：新仓库里的 `frosty-vl/` 就是同一份代码。

## 如果你有自己的 fork

新 clone 的 `origin` 是 `https://github.com/nevenhsu/frosty.git`。要改为推送到你自己的仓库：

```bash
cd ~/AI/frosty
git remote set-url origin <你的 fork 地址>
```

## 注意

- **不要重命名新仓库里的 `frosty-vl/`。** setup 和启动器都按这个名称找它。
- **模型放在别的位置？** `FVL_QWEN21_MODEL_DIR` 和 `FVL_COMFYUI_DIR` 依然可用，
  详见 [macOS Turbo 安装指南](MACOS-TURBO-SETUP.md)。
- **漏了第 2 步？** setup 会发现 `frosty/` 旁边还有旧文件夹，在创建或下载任何东西之前就停下来。
  按上面移动好再运行一次即可。
