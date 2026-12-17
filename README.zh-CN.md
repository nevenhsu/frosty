<p align="center">
  <img src="frosty-vl/assets/frosty-cover.jpg" alt="Frosty Studio — 本地 AI 生图工作室" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <strong>简体中文</strong>
</p>

# Frosty Studio

**以本地 Qwen Image 2.1 为核心，整合视频创作与 MCP Agent 工作流的统一本地工作室。**

Frosty Studio 将本地文生图、多参考图编辑与合成、透明背景 RGBA 流程、SeedVR2 高清放大、视频生成以及 MCP 智能体工具整合在一个轻量级 Web 应用中。无论是在 Apple Silicon 还是 NVIDIA CUDA 上通过浏览器使用、接入你的 AI 助手，还是直接调用任务 API，均可高效运行。

**[从这里开始](frosty-vl/GETTING-STARTED.md)** · **[macOS Turbo 安装指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)** · **[Windows 生图安装](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md)** · **[接入 AI 助手（MCP）](frosty-vl/MCP.md)** · **[Agent 自动安装手册](AGENT-INSTRUCTIONS.md)**

> **从 `frosty-vl` 来的？** 这里就是它的新家。模型和 ComfyUI 移过来即可，不用重新下载：[迁移说明](frosty-vl/docs/MIGRATING-FROM-FROSTY-VL.zh-CN.md)。

[图像工作室功能](frosty-vl/IMAGE-STUDIO.md) · [视频工作室功能](frosty-vl/VIDEO-STUDIO.md) · [视频后端安装](frosty-vl/docs/VIDEO-SETUP.md) · [常见问题排查](frosty-vl/docs/TROUBLESHOOTING.md)

---

## 选择你的工作区

| 模块 | 核心功能 | 环境要求 |
| --- | --- | --- |
| **Frosty Image** | 全新 v3 改版 Qwen Image 2.1 工作室：7 种独立工作流、RGBA 透明图、局部重绘、标注修改、移除背景、官方提示词润色、SeedVR2 放大 ×2、独立图库与回收站 | 本地模型权重 + NVIDIA/CUDA（已在 Windows RTX 4080 16 GB NF4 实测），或 Apple Silicon Mac 搭配 ComfyUI（Turbo 配置已在 M1 Pro 16 GB 实测） |
| **Frosty VL** | 队列式视频生成、Scene Lab 多镜头分镜（2–8 幕）、首帧生视频、按引擎自适应参数与可恢复视频库 | 需另行配置兼容的视频后端，硬件要求视具体模型而定 |
| **Frosty MCP** | 12 个 MCP 工具，让 AI 助手直接驱动图像与视频工作区 | Python 3.10+ 与可访问的 Studio 地址；助手端无需 GPU 或模型权重 |

按需安装即可。仓库本身就是安装文件夹：代码在 `frosty-vl/`，setup 会在旁边加上 `comfyui/` 和 `qwen21-downloads/`。模型权重需单独下载；同时配置两个引擎并不会让两个模型同时装入单张显卡。

---

## Frosty Image 工作室（v3 全新改版）

![深色主题下的 Frosty Image 工作区](frosty-vl/assets/frosty-image-workspace.jpg)

*v3 Studio 的“文生图”，在 Apple Silicon Mac 本地运行（Qwen Image 2.1 Turbo）。预设示例的缩略图由它生成。*

新版 Image 工作室围绕“清晰明确的工作流”、“WCAG AA 高对比度深色配色”、“零框架原生 HTML/CSS/JS”以及“16 GB 内存设备友好反馈”进行了全面重构。

### 7 种独立工作流

不再隐式自动切换模式——直接在左侧按 **创建（Create）**、**编辑（Edit）**、**增强（Enhance）** 分组选择所需流程。每种流程均提供简洁的首次使用引导弹窗（支持“不再显示此介绍”，随时可点击 `ⓘ` 重新查看）：

| 分组 | 工作流 | 功能说明 |
| --- | --- | --- |
| **创建** | **文生图（Text to image）** | 根据提示词生成新图，内置 Quick Start 示例模板、7 种画幅比例、`384`/`512`/`1K`/`2K` 预设尺寸、自定义宽高、步数、种子及 1–4 张连续生成 |
| **创建** | **透明背景图（Transparent image）** | 生成 RGBA 透明 PNG 或编辑透明图层，画布支持 `棋盘格 \| 深色 \| 浅色` 背景切换以便检查透明边缘 |
| **编辑** | **编辑与合成（Edit & combine）** | 编辑单张图片或组合多张参考图（在提示词中用 `image 1`、`image 2` 引用），支持拖拽排序与提示词快捷插入标签（macOS ComfyUI Turbo 编码器支持最多 16 槽；Diffusers 支持 10 槽） |
| **编辑** | **局部重绘（Inpaint）** | 使用悬浮画笔工具栏涂抹蒙版或上传蒙版，可选“保留涂抹区域外的像素”并与原图合成 |
| **编辑** | **标注修改（Mark up）** | 直接在图上用 3 种高对比度颜色绘制 `画圈 / 箭头 / 画笔` 标记，并用文字说明修改要求 |
| **编辑** | **移除背景（Remove background）** | 输入需保留的主体名称即可输出透明 PNG，并提供左右分屏的“原图 / 去背棋盘格”实时对比 |
| **增强** | **放大 ×2（Upscale ×2 · SeedVR2）** | 无需提示词的 2 倍真实细节放大，支持最高 1 MP（`1,048,576 px`）输入；超限时显示实时像素条并提供一键 **缩小至 ≤ 1 MP** |

### 核心界面与体验升级

- **分步引导面板与固定底部操作栏（Sticky Footer）：** 清晰编号步骤、底部常驻生成按钮与 `⌘ ↵` / `Ctrl ↵` 快捷键；缺少必填项时明确提示缺失内容（如 `尚缺：提示词`、`尚缺：将图片缩小至 ≤ 1 MP`、`尚缺：本地生图引擎连接`），不再盲猜按钮为何禁用。
- **独立全宽图库（`/image/gallery`）与回收站视图：** 支持多选、卡片悬停快捷栏（`编辑` / `×2` / `移至回收站`）、右侧滑入详情抽屉（`复用设置`、`编辑此图`、`局部重绘`、`放大 ×2`、`下载`、`移至回收站`）；回收站展示本地磁盘占用与元数据，支持撤销与恢复（不提供永久清空命令以防误删）。
- **实时系统内存监控与异常恢复：** 顶栏实时显示统一内存占用（`/api/system/memory`），高负载时自动预警（选择 `2K` 时提示高内存风险）；引擎状态胶囊实时反映 `就绪 / 运行中 / 离线`；离线或显存/内存不足（OOM）失败时保留已输入的提示词与种子，并提供自动重连及一键 **以 1K 重试**。
- **官方 Qwen 提示词润色与可选 DWM：** 可配合官方 9B PE-T2I / PE-I2I 权重预览、修改后应用润色结果，或在生成前自动润色；配置对应方向库后还支持图像 DWM 运行时控制。
- **响应式布局与三语界面：** 视口缩窄至 `≤ 720px`（如 macOS 分屏）时自动将侧边栏折叠为顶部工作流下拉菜单与 `控制项 | 画布` 切换；顶栏最右侧提供紧凑语言下拉菜单，支持 **English / 繁體中文 / 简体中文**。

完整参数限制与 API 示例请参阅 [Image Studio 指南](frosty-vl/IMAGE-STUDIO.md)；Apple Silicon 一键安装请参阅 [macOS Turbo 指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)；Windows NVIDIA/CUDA 安装请参阅 [Windows 生图安装](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md)。

---

## Frosty VL：从单镜头到多幕视频

![包含 Create、Scene Lab、Jobs 与 Gallery 的 Frosty VL 工作区](frosty-vl/assets/frosty-video-workspace.jpg)

*界面预览采用预览后端截取；1.2 新工作流的实际 VL 模型推理尚未重新验证。*

- **队列化生成与刷新重连：** 实时追踪任务状态、分镜进度、错误信息与结果链接，刷新页面可重新接入运行中的任务。
- **灵活镜头编写：** 支持自然语言提示词、结构化 JSON，或使用本地 Shot Builder 调整镜头、光线、运动与音效。
- **Scene Lab（2–8 幕分镜）：** 支持排序、复制、设置时长，并通过 FFmpeg 拼接成完整视频；可沿用前一段末帧保持镜头连贯。
- **图生视频衔接：** 支持上传首帧或直接选取 Frosty Image 图库作品；角色参考与原生音频将按引擎能力自动呈现。
- **可恢复视频库：** 浏览器草稿保留文本与参数；支持图库检索、复用设置、下载、删除、撤销与回收站恢复。

现有模块化 Qwen3-VL 视频适配器需配合兼容的扩散管线结构（普通 Qwen3-VL 对话权重不适用），自带 Docker Compose 拓扑面向双 B200 级别 GPU；另可选用 Wan 2.2 TI2V 5B 适配器。**Frosty Image 与 MCP 均不需要上述视频硬件配置**，详见 [视频安装指南](frosty-vl/docs/VIDEO-SETUP.md)。

---

## Frosty MCP：让 AI 助手共用同一个 Studio

[MCP 伴随服务](frosty-vl/MCP.md) 将智能体的工具调用转换为 Studio 任务，助手端无需加载模型。支持本地 **stdio** 模式，或在私有网络 / VPN 下使用带鉴权的 **Streamable HTTP**。

| 使用场景 | MCP 工具 |
| --- | --- |
| 状态发现与生成 | `frosty_status`, `frosty_generate_image`, `frosty_enhance_prompt`, `frosty_generate_video` |
| 进度追踪与取消 | `frosty_job`, `frosty_video_jobs`, `frosty_cancel_job` |
| 媒体浏览与预览 | `frosty_gallery`, `frosty_asset`, `frosty_preview_image` |
| 可恢复清理 | `frosty_trash`, `frosty_restore` |

标准智能体循环为 **发现（discover）→ 提交（submit）→ 轮询（poll）→ 检查（inspect）→ 交付（deliver）**。返回的 job ID 仅表示已入队，不代表渲染完成。参考图支持图库 ID、Data URL 或明确放行的本地路径。

**[MCP 安装与客户端配置示例](frosty-vl/MCP.md)** · **[交给 AI 助手的安装手册](AGENT-INSTRUCTIONS.md)**

---

## 系统架构与路由

![Frosty 架构：浏览器与 Agent 连接至 Studio，再分别路由至图像与视频引擎](frosty-vl/assets/frosty-architecture.svg)

- **Studio（`:8890`）** 提供 `/image`、`/image/gallery`、`/video`、`/api/engines`、`/api/system/memory` 及任务 API；`/` 根据配置跳转至默认工作区。
- **Image 引擎（`:8899`）** 负责图像任务、输出文件与可恢复回收站（Windows/CUDA 由 Diffusers 驱动；macOS 通过 ComfyUI 适配器连接 `:8188`）。同时启用视频引擎时使用独立端口。
- **MCP** 连接至 Studio 而非直接连接渲染引擎。stdio 模式无需监听端口；可选 HTTP 模式默认监听 `:8891/mcp`。

如需同时运行图像与视频工作区，请以 [组合配置示例](frosty-vl/config/engines.combined.example.json) 为起点进行修改。

---

## 快速开始

### Apple Silicon Mac（Qwen Image 2.1 Turbo + SeedVR2）

**最简单：clone 下来，再双击两次。** 先获取仓库：

```bash
git clone https://github.com/nevenhsu/frosty.git
```

然后在 `frosty` 文件夹里：

1. **`Frosty Setup.app`**（雪花＋绿色箭头）：安装或修复全部。可随时重新运行，会更新整个仓库（仅在没有本地修改时）、补上缺少的内容，没有变动时几秒内直接完成。
2. **`Frosty Studio.app`**（雪花）：setup 成功后出现在它旁边。启动所有服务并打开浏览器；运行中再双击，可选 **Open（打开）** 或 **Stop（停止）**。

**要释放内存**：关闭它打开的终端窗口（选“终止”）、在窗口里按 Control+C，或双击 `Frosty Studio.app` 选 **Stop**。在终端运行 `frosty-vl/start-frosty-qwen21 --stop` 效果相同。

不是 clone，而是在 GitHub 点“Download ZIP”下载的？macOS 会拦截 ZIP 里的 App，请改用终端运行 setup：在解压后的文件夹打开终端，粘贴 `/bin/bash frosty-vl/setup-qwen21-macos.command`。它生成的 `Frosty Studio.app` 可以直接双击打开。ZIP 版不会自动更新，要更新请改用 clone。

单条安装命令即可自动下载并完成 SHA-256 校验：Qwen Image 2.1（`Q4_K_M`）、Viggle Turbo v0.3 LoRA 以及 SeedVR2 3B 放大 ×2 模型：

```bash
/bin/bash frosty-vl/setup-qwen21-macos.command
frosty-vl/start-frosty-qwen21
```

也可以运行 `frosty-vl/start-frosty-qwen21` 后自行访问 `http://127.0.0.1:8890/image`。如需使用基础版可传入 `--base`，或运行 `--turbo --check-only` 校验现有环境。详见 [macOS Turbo 安装指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)。

### 从 frosty-vl 迁移

已经用旧的 `frosty-vl` 仓库安装过？模型（约 19 GB）和 ComfyUI 只需要移过来。setup 按文件夹名称找它们，所以要先手动移动并重命名这两个文件夹：`ComfyUI/` 改为 `frosty/comfyui/`（小写），`qwen21-downloads/` 移入 `frosty/`。先关闭 Frosty 的终端窗口，再粘贴：

```bash
cd ~/AI   # 存放 ComfyUI、frosty-vl、qwen21-downloads 的文件夹
git clone https://github.com/nevenhsu/frosty.git frosty
mv ComfyUI frosty/comfyui            # 改为小写
mv qwen21-downloads frosty/qwen21-downloads
for p in .venv-comfy .venv-mcp .env outputs; do [ -e "frosty-vl/$p" ] && mv "frosty-vl/$p" "frosty/frosty-vl/$p"; done
for d in server/data comfyui/data; do [ -d "frosty-vl/$d" ] && rsync -a --ignore-existing "frosty-vl/$d/" "frosty/frosty-vl/$d/"; done
mv start-comfyui-qwen21.command* start-frosty-qwen21.command "Frosty Studio.app" ~/.Trash/ 2>/dev/null
open "frosty/Frosty Setup.app"       # 校验模型、沿用 ComfyUI、添加 Frosty Studio.app
```

每个模型都应该显示 `Verified; skipping download.`。完整步骤、确认方式和 fork 的 remote 设置：[迁移说明](frosty-vl/docs/MIGRATING-FROM-FROSTY-VL.zh-CN.md)。

### Windows / NVIDIA CUDA、视频或 MCP

1. **选择安装路径：** 在 [安装路径总表](frosty-vl/GETTING-STARTED.md) 中选择仅安装 Image、Video、MCP 或组合方案。
2. **权重与代码分离：** 建议将模型权重与输出目录放在 Git 仓库之外（通过 `FVL_MODEL_DIR`、`FVL_OUTPUT_DIR` 指定）。
3. **控制访问范围：** 单机使用保持 loopback；远程访问请通过 WireGuard 或 SSH 隧道。Studio 与底层引擎不提供用户账号与登录鉴权，MCP 的 HTTP 令牌仅保护 MCP 端点。

你也可以让 AI 助手依据 [AGENTS.md](AGENTS.md) 与 [AGENT-INSTRUCTIONS.md](AGENT-INSTRUCTIONS.md) 自动完成全流程安装与验收。

---

## 已验证范围与硬件边界

- **自动化测试：** 1.2 代码库通过了 **76 项 Python 测试与 8 项 UI 工作流测试**，覆盖真实 MCP stdio/HTTP 客户端、鉴权检查、任务生命周期、回收站恢复以及 FFmpeg 合成。
- **Windows / CUDA（NF4）：** 已在 RTX 4080 16 GB 上验证多参考图、官方 PE-T2I / PE-I2I 润色、蒙版重绘与 RGBA 透明输出。
- **Apple Silicon（ComfyUI Turbo）：** 已在 M1 Pro 16 GB 上实测——512 × 512 v0.3 Turbo 约 110 秒完成；SeedVR2 放大 ×2 约 2 分钟（`512 → 1024`）及 7.5 分钟（`1024 → 2048`）。在 16 GB 统一内存下，`2K` 分辨率或大量参考图仍可能超出内存上限。
- **持久化边界：** 运行中的任务记录与队列保存在内存中，进程重启后不会续跑；已保存的图片、元数据文件与回收站持久化存储在磁盘上。本项目不包含多用户隔离、托管账号或公开分享功能。

---

## 文档索引

| 文档 | 用途 |
| --- | --- |
| [快速上手](frosty-vl/GETTING-STARTED.md) | 选择安装路径并查看前置条件 |
| [macOS Turbo 安装指南](frosty-vl/docs/MACOS-TURBO-SETUP.md) | Apple Silicon ComfyUI + Qwen Image 2.1 Turbo + SeedVR2 安装 |
| [Windows 生图安装](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md) | Windows/CUDA 环境配置、模型校验下载与首次生图 |
| [ComfyUI 图像适配器](frosty-vl/COMFYUI-IMAGE.md) | 将 Frosty Image 接入现有 ComfyUI 工作流 |
| [Image Studio 指南](frosty-vl/IMAGE-STUDIO.md) | 工作流、提示词润色、编辑工具、参数限制、DWM 与 Image API |
| [视频后端安装](frosty-vl/docs/VIDEO-SETUP.md) | 视频模型兼容性、Docker 拓扑与验证 |
| [Video Studio 指南](frosty-vl/VIDEO-STUDIO.md) | 队列、Scene Lab、图库、持久化与 Video API |
| [MCP 指南](frosty-vl/MCP.md) | 伴随服务安装、客户端配置、12 个工具与网络访问 |
| [Agent 安装手册](AGENT-INSTRUCTIONS.md) | 供 AI 助手执行的端到端安装与验收手册 |
| [常见问题排查](frosty-vl/docs/TROUBLESHOOTING.md) | 常见安装、内存、模型、队列与网络故障排查 |
| [开发指南](frosty-vl/docs/DEVELOPMENT.md) | 源码结构、本地检查与贡献说明 |
| [视觉素材说明](frosty-vl/assets/README.md) | 品牌标识、截图来源与素材说明 |

[ComfyUI 集成节点](frosty-vl/comfyui/README.md) 为可选的视频控制节点，仅使用 Image 或 MCP 时无需安装。

---

## 上游项目与许可证

Frosty Studio 基于独立提供的开源模型运行环境构建：[Qwen Image 2.1](https://huggingface.co/Qwen/Qwen-Image-2.1)、[Qwen 官方实现](https://github.com/QwenLM/Qwen-Image-2.1)、[官方 Demo](https://modelscope.cn/studios/EA-Qwen-Image/Qwen-Image-2.1)、[Diffusers](https://github.com/huggingface/diffusers) 与 [MCP Python SDK](https://py.sdk.modelcontextprotocol.io/)。

分发条款详见 [LICENSE](frosty-vl/LICENSE)、[NOTICE](frosty-vl/NOTICE) 与 [LICENSE-NOTICE.md](frosty-vl/LICENSE-NOTICE.md)。模型许可证各自独立，公开 Git 仓库不包含基础模型权重、图像 DWM 方向库或受许可的视频方向 `.npy` 文件。内置的 Qwen 提示词润色适配器拥有独立的 [来源与许可证说明](frosty-vl/server/vendor/qwen_pe/PROVENANCE.md)。
