<p align="center">
  <img src="frosty-vl/assets/frosty-cover.jpg" alt="Frosty Studio — 本機 AI 生圖工作室" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>繁體中文</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

# Frosty Studio

**以本機 Qwen Image 2.1 為核心，整合影片製作與 MCP Agent 工作流程的統一創作環境。**

Frosty Studio 將本機文字生圖、多圖編輯與合成、透明背景 RGBA 流程、SeedVR2 高畫質放大、影片生成以及 MCP 助理工具整合在同一個輕量級網頁應用中。無論是在 Apple Silicon 或 NVIDIA CUDA 上透過瀏覽器操作、連接你的 AI 助理，或直接呼叫任務 API，都能流暢運行。

**[從這裡開始](frosty-vl/GETTING-STARTED.md)** · **[macOS Turbo 安裝指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)** · **[Windows 生圖安裝](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md)** · **[連接 AI 助理（MCP）](frosty-vl/MCP.md)** · **[Agent 自動安裝手冊](AGENT-INSTRUCTIONS.md)**

> **從 `frosty-vl` 來的？** 這裡就是它的新家。模型和 ComfyUI 搬過來即可，不用重新下載：[搬家說明](frosty-vl/docs/MIGRATING-FROM-FROSTY-VL.zh-TW.md)。

[圖片工作室功能](frosty-vl/IMAGE-STUDIO.md) · [影片工作室功能](frosty-vl/VIDEO-STUDIO.md) · [影片後端安裝](frosty-vl/docs/VIDEO-SETUP.md) · [疑難排解](frosty-vl/docs/TROUBLESHOOTING.md)

---

## 選擇你的工作區

| 模組 | 提供功能 | 環境需求 |
| --- | --- | --- |
| **Frosty Image** | 全新 v3 改版 Qwen Image 2.1 工作室：7 種獨立工作流程、RGBA 透明圖、局部重繪、標記修改、移除背景、官方提示詞潤飾、SeedVR2 放大 ×2、獨立圖庫與垃圾桶 | 本機模型權重＋NVIDIA/CUDA（已於 Windows RTX 4080 16 GB NF4 實測），或 Apple Silicon Mac 搭配 ComfyUI（Turbo 設定檔已於 M1 Pro 16 GB 實測） |
| **Frosty VL** | 佇列式影片生成、Scene Lab 多場次分鏡（2–8 幕）、首幀轉影片、依引擎自動調整參數與可復原影片庫 | 需另行配置相容的影片後端，硬體需求視模型而定 |
| **Frosty MCP** | 12 組 MCP 工具，讓 AI 助理直接驅動圖片與影片工作區 | Python 3.10+ 與可連線的 Studio 位址；助理端無須 GPU 或模型權重 |

僅需安裝你用得到的模組。repo 本身就是安裝資料夾：程式碼在 `frosty-vl/`，setup 會在旁邊加上 `comfyui/` 和 `qwen21-downloads/`。模型權重需另行下載；同時設定兩個引擎並不會讓兩個模型同時塞進單張顯示卡。

---

## Frosty Image 工作室（v3 全新改版）

![深色主題下的 Frosty Image 工作區](frosty-vl/assets/frosty-image-workspace.jpg)

*v3 Studio 的「文字生圖」，在 Apple Silicon Mac 本機執行（Qwen Image 2.1 Turbo）。預設範例的縮圖是它生成的。*

新版 Image 工作室圍繞「明確的工作流程」、「WCAG AA 高對比深色色票」、「零框架原生 HTML/CSS/JS」與「16 GB 記憶體裝置友善回饋」全面重新設計。

### 7 種獨立工作流程

不再自動跳轉模式——直接在左側依 **建立（Create）**、**編輯（Edit）**、**強化（Enhance）** 分組選擇工作流程。每種流程均提供簡潔的首次使用介紹視窗（支援「不再顯示此介紹」，並可隨時點擊 `ⓘ` 重新開啟）：

| 分組 | 工作流程 | 功能說明 |
| --- | --- | --- |
| **建立** | **文字生圖（Text to image）** | 從提示詞生成新圖，內建 Quick Start 快速範例、7 種畫面比例、`384`/`512`/`1K`/`2K` 預設尺寸、自訂寬高、步數、種子碼與 1–4 張連續生成 |
| **建立** | **透明背景圖（Transparent image）** | 生成 RGBA 透明 PNG 或編輯透明圖層，畫布提供 `棋盤格 \| 深色 \| 淺色` 底圖切換以檢查去背邊緣 |
| **編輯** | **編輯與合成（Edit & combine）** | 修改單張圖片或合成多張參考圖（在提示詞以 `image 1`、`image 2` 指定），支援拖曳排序與提示詞快捷插入標籤（macOS ComfyUI Turbo 編碼器支援最多 16 槽；Diffusers 支援 10 槽） |
| **編輯** | **局部重繪（Inpaint）** | 使用浮動筆刷工具列塗抹遮罩或上傳遮罩，並可勾選「保留塗抹範圍以外的像素」進行原圖合成 |
| **編輯** | **標記修改（Mark up）** | 直接在圖上以 3 種高對比色彩繪製 `圈選 / 箭頭 / 畫筆` 記號，再用文字描述修改內容 |
| **編輯** | **移除背景（Remove background）** | 輸入欲保留的主體名稱即可輸出透明 PNG，並提供左右分割的「原圖／去背棋盤格」即時對比 |
| **強化** | **放大 ×2（Upscale ×2 · SeedVR2）** | 免提示詞的 2 倍真實細節放大，支援最高 1 MP（`1,048,576 px`）輸入；超過上限時顯示即時像素量表並提供一鍵 **縮小至 ≤ 1 MP** |

### 核心介面與體驗升級

- **引導式設定欄與固定底部操作列（Sticky Footer）：** 清晰編號步驟、固定於底部的生成按鈕與 `⌘ ↵` / `Ctrl ↵` 快捷鍵；條件不足時明確提示缺項（例如 `尚缺：提示詞`、`尚缺：將圖片縮小至 ≤ 1 MP`、`尚缺：本機生圖引擎連線`），不再讓人猜測為何無法點擊。
- **獨立全寬圖庫（`/image/gallery`）與垃圾桶檢視：** 支援多選、卡片懸停快捷列（`編輯` / `×2` / `移至垃圾桶`）、右側滑入詳情抽屜（`沿用設定`、`編輯此圖`、`局部重繪`、`放大 ×2`、`下載`、`移至垃圾桶`）；垃圾桶顯示本機磁碟佔用與中繼資料，支援復原與撤銷（不提供永久清空指令以避免誤刪）。
- **即時系統記憶體儀表與異常復原：** 頂欄即時監控統一記憶體（`/api/system/memory`），高負載時自動警示（選擇 `2K` 顯示高記憶體提醒）；引擎狀態膠囊即時顯示 `就緒 / 運算中 / 離線`；離線或 OOM 失敗時保留已輸入的提示詞與種子碼，並提供自動重連與一鍵 **改以 1K 重試**。
- **官方 Qwen 提示詞潤飾與選用 DWM：** 可搭配官方 9B PE-T2I / PE-I2I 權重預覽、微調後套用潤飾結果，或於生成前自動潤飾；若配置對應的方向庫，亦支援圖片 DWM 執行期控制。
- **響應式版面與三語系介面：** 視窗縮小至 `≤ 720px`（如 macOS 分割視窗）時自動收合側欄為頂部流程下拉選單與 `控制項 | 畫布` 切換；頂欄最右側提供緊湊語系下拉選單，支援 **English / 繁體中文 / 简体中文**。

完整參數上限與 API 範例請見 [Image Studio 指南](frosty-vl/IMAGE-STUDIO.md)；Apple Silicon 一鍵安裝請見 [macOS Turbo 指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)；Windows NVIDIA/CUDA 安裝請見 [Windows 生圖安裝](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md)。

---

## Frosty VL：從單一鏡頭到多幕影片

![包含 Create、Scene Lab、Jobs 與 Gallery 的 Frosty VL 工作區](frosty-vl/assets/frosty-video-workspace.jpg)

*介面預覽使用預覽後端擷取；新版 1.2 工作流程的實際 VL 模型推論尚未重新驗證。*

- **背景佇列與斷線續看：** 即時顯示任務進度、分鏡狀態、錯誤與成果連結，重新整理頁面可自動接回執行中的任務。
- **彈性鏡頭描述：** 支援自然語言提示詞、結構化 JSON，或使用本機 Shot Builder 調整運鏡、光影、動態與聲音。
- **Scene Lab（2–8 幕分鏡）：** 支援排序、複製、設定各幕秒數，並透過 FFmpeg 串接成完整影片；可沿用前一段末幀維持轉場連貫。
- **圖片轉動態：** 可上傳首幀或直接挑選 Frosty Image 圖庫作品；角色參考與原生音效將依引擎能力自動顯示。
- **可復原影片庫：** 瀏覽器草稿保留文字與設定；支援圖庫搜尋、沿用設定、下載、刪除、復原與垃圾桶還原。

既有模組化 Qwen3-VL 影片介面需搭配相容的擴散模型管線（一般 Qwen3-VL 對話權重不適用），內建 Docker Compose 拓撲鎖定雙 B200 等級 GPU；另可選用 Wan 2.2 TI2V 5B 載入器。**Frosty Image 與 MCP 皆不需要上述影片硬體規格**，詳見 [影片安裝指南](frosty-vl/docs/VIDEO-SETUP.md)。

---

## Frosty MCP：讓 AI 助理共用同一個 Studio

[MCP 伴隨工具](frosty-vl/MCP.md) 會將助理的工具呼叫轉換為 Studio 任務，助理端不需載入任何模型。支援本機 **stdio** 模式，或於私有網路／VPN 下使用帶驗證的 **Streamable HTTP**。

| 使用情境 | MCP 工具 |
| --- | --- |
| 探索狀態與生成 | `frosty_status`, `frosty_generate_image`, `frosty_enhance_prompt`, `frosty_generate_video` |
| 追蹤與取消任務 | `frosty_job`, `frosty_video_jobs`, `frosty_cancel_job` |
| 瀏覽與檢視素材 | `frosty_gallery`, `frosty_asset`, `frosty_preview_image` |
| 可復原清理 | `frosty_trash`, `frosty_restore` |

標準助理流程為 **探索（discover）→ 提交（submit）→ 輪詢（poll）→ 檢視（inspect）→ 交付（deliver）**。回傳的 job ID 僅代表已排入佇列而非完成算圖。參考圖可傳入圖庫 ID、Data URL 或明確允許的本機路徑。

**[MCP 安裝與用戶端設定範例](frosty-vl/MCP.md)** · **[交給 AI 助理的安裝手冊](AGENT-INSTRUCTIONS.md)**

---

## 系統架構與路由

![Frosty 架構：瀏覽器與 Agent 連線至 Studio，再分別路由至圖片與影片引擎](frosty-vl/assets/frosty-architecture.svg)

- **Studio（`:8890`）** 提供 `/image`、`/image/gallery`、`/video`、`/api/engines`、`/api/system/memory` 與任務 API；`/` 依設定導向預設工作區。
- **Image 引擎（`:8899`）** 管理生圖任務、輸出檔與可復原垃圾桶（Windows/CUDA 由 Diffusers 驅動；macOS 透過 ComfyUI 轉接器連接 `:8188`）。同時啟用影片引擎時會使用獨立連接埠。
- **MCP** 連線至 Studio 而非直接連向算圖引擎。stdio 模式無須開埠；選用 HTTP 模式預設監聽 `:8891/mcp`。

若要同時整合圖片與影片工作區，請參考 [整合設定範例](frosty-vl/config/engines.combined.example.json)。

---

## 快速開始

### Apple Silicon Mac（Qwen Image 2.1 Turbo + SeedVR2）

**最簡單：clone 下來，再雙擊兩次。** 先取得 repo：

```bash
git clone https://github.com/nevenhsu/frosty.git
```

然後在 `frosty` 資料夾裡：

1. **`Frosty Setup.app`**（雪花＋綠色箭頭）：安裝或修復全部。可隨時重按，會更新整個 repo（只在沒有本機修改時）、補上缺少的東西，沒有變動時幾秒內直接完成。
2. **`Frosty Studio.app`**（雪花）：setup 成功後出現在它旁邊。啟動所有服務並打開瀏覽器；執行中再雙擊，可選 **Open（開啟）** 或 **Stop（停止）**。

**要釋放記憶體**：關掉它開的終端機視窗（選「終止」）、在視窗裡按 Control+C，或雙擊 `Frosty Studio.app` 選 **Stop**。在終端機執行 `frosty-vl/start-frosty-qwen21 --stop` 也一樣。

不是 clone，而是在 GitHub 按「Download ZIP」下載的？macOS 會擋住 ZIP 裡的 App，請改用終端機執行 setup：在解壓後的資料夾開啟終端機，貼上 `/bin/bash frosty-vl/setup-qwen21-macos.command`。它產生的 `Frosty Studio.app` 可以直接雙擊開啟。ZIP 版不會自動更新，要更新請改用 clone。

單一指令即可自動下載並透過 SHA-256 驗證 Qwen Image 2.1（`Q4_K_M`）、Viggle Turbo v0.3 LoRA 與 SeedVR2 3B 放大 ×2 模型：

```bash
/bin/bash frosty-vl/setup-qwen21-macos.command
frosty-vl/start-frosty-qwen21
```

也可以執行 `frosty-vl/start-frosty-qwen21` 後自行開啟 `http://127.0.0.1:8890/image`。如需切換回基礎版可加上 `--base`，或使用 `--turbo --check-only` 驗證現有環境。詳見 [macOS Turbo 安裝指南](frosty-vl/docs/MACOS-TURBO-SETUP.md)。

### 從 frosty-vl 搬家

已經用舊的 `frosty-vl` repo 安裝過？模型（約 19 GB）和 ComfyUI 只需要搬過來。setup 是用資料夾名稱找它們的，所以要先手動搬移並改名這兩個資料夾：`ComfyUI/` 改成 `frosty/comfyui/`（小寫），`qwen21-downloads/` 搬進 `frosty/`。先關掉 Frosty 的終端機視窗，再貼上：

```bash
cd ~/AI   # 放 ComfyUI、frosty-vl、qwen21-downloads 的資料夾
git clone https://github.com/nevenhsu/frosty.git frosty
mv ComfyUI frosty/comfyui            # 改成小寫
mv qwen21-downloads frosty/qwen21-downloads
for p in .venv-comfy .venv-mcp .env outputs; do [ -e "frosty-vl/$p" ] && mv "frosty-vl/$p" "frosty/frosty-vl/$p"; done
for d in server/data comfyui/data; do [ -d "frosty-vl/$d" ] && rsync -a --ignore-existing "frosty-vl/$d/" "frosty/frosty-vl/$d/"; done
mv start-comfyui-qwen21.command* start-frosty-qwen21.command "Frosty Studio.app" ~/.Trash/ 2>/dev/null
open "frosty/Frosty Setup.app"       # 驗證模型、沿用 ComfyUI、加上 Frosty Studio.app
```

每個模型都應該顯示 `Verified; skipping download.`。完整步驟、確認方式和 fork 的 remote 設定：[搬家說明](frosty-vl/docs/MIGRATING-FROM-FROSTY-VL.zh-TW.md)。

### Windows / NVIDIA CUDA、影片或 MCP

1. **選擇安裝路徑：** 依 [安裝指南總表](frosty-vl/GETTING-STARTED.md) 挑選單獨安裝 Image、Video、MCP 或整合配置。
2. **分離模型與程式碼：** 建議將權重與輸出目錄置於 Git 之外（透過 `FVL_MODEL_DIR`、`FVL_OUTPUT_DIR` 指定）。
3. **規劃連線範圍：** 單機使用維持 loopback；遠端存取請搭配 WireGuard 或 SSH 通道。Studio 與底層引擎不含帳號登入機制，MCP 的 HTTP Token 僅保護 MCP 端點。

你也可以直接請 AI 助理依據 [AGENTS.md](AGENTS.md) 與 [AGENT-INSTRUCTIONS.md](AGENT-INSTRUCTIONS.md) 完成全流程安裝與驗證。

---

## 已驗證項目與硬體邊界

- **自動化測試：** 1.2 版本程式碼已通過 **76 項 Python 測試與 8 項 UI 工作流程測試**，涵蓋真實 MCP stdio/HTTP 用戶端、驗證檢查、任務生命週期、垃圾桶復原與 FFmpeg 合成。
- **Windows / CUDA（NF4）：** 已於 RTX 4080 16 GB 驗證參考圖編輯、官方 PE-T2I / PE-I2I 潤飾、遮罩重繪與 RGBA 透明輸出。
- **Apple Silicon（ComfyUI Turbo）：** 已於 M1 Pro 16 GB 實測——512 × 512 v0.3 Turbo 約 110 秒完成；SeedVR2 放大 ×2 約 2 分鐘（`512 → 1024`）與 7.5 分鐘（`1024 → 2048`）。在 16 GB 統一記憶體下，`2K` 解析度或大量參考圖仍可能超出記憶體容量。
- **資料保存邊界：** 執行中的任務紀錄與佇列存在記憶體內，重啟後不會續跑；已生成的圖片、中繼資料與垃圾桶皆永久保存於磁碟。本專案不提供多使用者隔離、雲端帳號或公開分享功能。

---

## 文件索引

| 文件 | 用途 |
| --- | --- |
| [開始使用](frosty-vl/GETTING-STARTED.md) | 選擇安裝路徑與確認前置需求 |
| [macOS Turbo 安裝指南](frosty-vl/docs/MACOS-TURBO-SETUP.md) | Apple Silicon ComfyUI + Qwen Image 2.1 Turbo + SeedVR2 安裝 |
| [Windows 生圖安裝](frosty-vl/docs/WINDOWS-IMAGE-SETUP.md) | Windows/CUDA 環境建置、模型驗證下載與首次生圖 |
| [ComfyUI 圖片轉接器](frosty-vl/COMFYUI-IMAGE.md) | 將 Frosty Image 接軌既有 ComfyUI 工作流 |
| [Image Studio 指南](frosty-vl/IMAGE-STUDIO.md) | 工作流程、提示詞潤飾、編輯工具、參數上限、DWM 與 Image API |
| [影片後端安裝](frosty-vl/docs/VIDEO-SETUP.md) | 影片模型相容性、Docker 拓撲與驗證 |
| [Video Studio 指南](frosty-vl/VIDEO-STUDIO.md) | 佇列、Scene Lab、圖庫、保存機制與 Video API |
| [MCP 指南](frosty-vl/MCP.md) | 伴隨工具安裝、用戶端設定、12 組工具與遠端連線 |
| [Agent 安裝手冊](AGENT-INSTRUCTIONS.md) | 給 AI 助理使用的端到端安裝與驗收指南 |
| [疑難排解](frosty-vl/docs/TROUBLESHOOTING.md) | 常見安裝、記憶體、模型、佇列與網路問題排查 |
| [開發指南](frosty-vl/docs/DEVELOPMENT.md) | 程式碼結構、本機檢查與貢獻方式 |
| [視覺素材說明](frosty-vl/assets/README.md) | 品牌視覺、截圖來源與素材說明 |

[ComfyUI 整合節點](frosty-vl/comfyui/README.md) 為選用的影片控制節點，使用 Image 或 MCP 時無須安裝。

---

## 上游專案與授權

Frosty Studio 整合多個另行提供的開源模型執行環境：[Qwen Image 2.1](https://huggingface.co/Qwen/Qwen-Image-2.1)、[Qwen 官方實作](https://github.com/QwenLM/Qwen-Image-2.1)、[官方 Demo](https://modelscope.cn/studios/EA-Qwen-Image/Qwen-Image-2.1)、[Diffusers](https://github.com/huggingface/diffusers) 與 [MCP Python SDK](https://py.sdk.modelcontextprotocol.io/)。

專案授權條款請參閱 [LICENSE](frosty-vl/LICENSE)、[NOTICE](frosty-vl/NOTICE) 與 [LICENSE-NOTICE.md](frosty-vl/LICENSE-NOTICE.md)。模型權重授權各自獨立，公開 Git 儲存庫不包含基礎模型權重、圖片 DWM 方向庫或受授權之影片方向 `.npy` 檔案。內附之 Qwen 提示詞潤飾轉接器另具獨立之 [來源與授權說明](frosty-vl/server/vendor/qwen_pe/PROVENANCE.md)。
