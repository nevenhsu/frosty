# Frosty Image Studio UI 改版：設計交接（v2 → 優化）

2026-12-16 · 給接手優化 UI 的設計者或 AI（例如 Gemini）

這份文件讓你不用看過先前的對話，就能接手優化 Figma 上的 v2 設計。請先讀完「必須保留的規則」再動手。

## 1. 你要做什麼

在 Figma 上優化 Frosty Image Studio 的 v2 畫面：版面、層次、易讀性、元件一致性、可及性（accessibility）。功能範圍和參數規則已經確定，不在這次的討論範圍內。

交付方式：

- **不要直接改 v2。** 在同一個檔案裡另開一個 Section，命名為 `Frosty Studio Redesign v3`，放在 v2 下方（y ≥ 1200）。可以先複製 v2 的畫面再修改。
- 畫面維持 1440 × 900、深色主題、英文介面。
- 每張畫面附一段改動說明：改了什麼、為什麼這樣改。也可以寫成一份 Markdown，和這份文件放在一起。
- 如果無法直接編輯 Figma，改用「畫面編號 + 具體修改規格」（尺寸、顏色、文字、位置）的方式提出建議。

## 2. 背景資料

| 項目 | 位置 |
| --- | --- |
| Figma 檔案 | https://www.figma.com/design/nPyhnEAmSBEJNBRLhy1sY6/Frosty-Studio?node-id=2-2 |
| 7 張畫面總覽圖 | [`docs/ui-redesign-v2.png`](ui-redesign-v2.png) |
| 已確認的改版計畫 | [`docs/UI-REDESIGN-PLAN.md`](UI-REDESIGN-PLAN.md) |
| 目前上線的介面程式 | `ui/image_studio.html`、`ui/image_studio.css`、`ui/image_studio.js` |
| 模型參數的實際來源 | 後端 `GET /health` 回傳的 `controls`（`server/comfy_image_serve.py`） |

產品是什麼：在 Mac（M1 Pro、16 GB 統一記憶體）本機跑 Qwen Image 2.1 生圖的網頁介面，所有圖片都存在本機。瀏覽器和生圖模型共用 16 GB 記憶體，所以介面必須輕量。

## 3. Figma 畫面清單

Section `Frosty Studio Redesign v2`（node `2:2`），檔案 key `nPyhnEAmSBEJNBRLhy1sY6`。

| # | 畫面 | Node ID | 要表達的重點 |
| --- | --- | --- | --- |
| 01 | Text to image | `2:5` | 工作流程清單、編號步驟（完成打勾）、展開的 Advanced、Turbo 模型鎖住的項目附原因 |
| 02 | Workflow intro (Inpaint) | `2:274` | 第一次選工作流程時跳出的介紹視窗：3 步驟示意、需要的輸入、模型限制、「Don’t show this intro again」，以及標示 ⓘ 按鈕可以重開 |
| 03 | Edit & combine | `2:510` | 圖片槽標上 image 1–3，名稱和 prompt 裡用的一致；有插入 image N 的 chip |
| 04 | Inpaint (painting) | `2:749` | 直接在畫布上塗抹、浮動工具列；按鈕顯示還缺什麼（Still needed: prompt） |
| 05 | Upscale ×2 (over limit) | `2:938` | 換成 SeedVR2 模型：來源圖超過 1 MP 時警告，並提供一鍵縮小 |
| 06 | Rendering + result | `2:1108` | 依階段顯示進度、結果卡片下方列出下一步動作、「Saved to Gallery」提示 |
| 07 | Gallery (own page) | `2:1297` | 獨立的全寬頁面：左側篩選、中間網格、多選時出現浮動列、右側詳細面板 |

尚未畫的狀態：Transparent image、Mark up、Remove background、Trash 檢視、錯誤狀態（引擎離線、生成失敗）、窄螢幕版面。

## 4. 必須保留的規則（不可「優化」掉）

1. **參數範圍以模型為準，不能自己發明。** 實作時一律從 `/health` 讀取；目前 Turbo 設定檔的值如下：

   | 參數 | Qwen Image 2.1 + Turbo LoRA（6 個工作流程） | SeedVR2 3B（Upscale ×2） |
   | --- | --- | --- |
   | Prompt | 必填（Remove background 改成填主體名稱） | 不使用 |
   | Output size | 384 / 512 / 1K / 2K，預設 512；7 種長寬比；自訂尺寸 ≥ 16 px | 固定為來源 ×2 |
   | Steps | 最小 1，預設 6 | 不使用 |
   | Images per run | 1–4，依序生成 | 1 |
   | Seed | 0 – 2⁶³−1，留空 = 隨機 | 不使用 |
   | Guidance | 鎖定為 1 → 隱藏或鎖住，並寫出原因 | 不使用 |
   | Negative prompt | 不支援 → 隱藏或鎖住，並寫出原因 | 不使用 |
   | Images in | Edit & combine 最多 16 張；Inpaint 最多 15 張（含原圖）+ 1 張遮罩；Mark up 和 Remove background 1 張 | 1 張，≤ 1,048,576 像素 |
   | Reference detail | 256 / 512 / 1024，預設 512 | 不使用 |
   | DWM | 實驗功能，需要另外載入；0–2 | 不使用 |

2. **先選工作流程，再顯示輸入。** 7 個工作流程分成 Create / Edit / Enhance 三組，每個都要寫出它在做什麼和「Needs」。不可以恢復「依有沒有參考圖自動切換」。
3. **每個工作流程都有介紹視窗**：第一次選到時跳出；底部有「Don’t show this intro again」（各工作流程分開記住）；面板標題旁的 ⓘ 隨時可以重開。
4. **Gallery 是獨立頁面**，有自己的網址 `/image/gallery`。Create 頁不能放相簿或作品列。Gallery 上的動作（Reuse / Edit / Inpaint / Upscale）會帶著那張圖回到 Create。
5. **沒有 Video 分頁。** 只有設定了影片引擎時才顯示；目前沒有影片引擎。
6. **按鈕要寫出還缺什麼**（例如 `Still needed: prompt`），不能只把按鈕變灰。
7. **介面要能用原生 HTML/CSS/JS 實作**，不用前端框架。避免大面積的 `backdrop-filter` 模糊、持續播放的動畫、大型影片或 Lottie，因為瀏覽器和生圖模型搶的是同一塊記憶體。
8. **英文介面**；保留 `⌘ ↵` 生成的快捷鍵提示。

## 5. 目前的設計規格（v2）

v2 沒有建立 Figma variables 或 components，所有數值都是直接寫在圖層上的。

**顏色**

| 用途 | 值 |
| --- | --- |
| 頁面背景 | `#0B1014` |
| 面板 / 次面板 / 卡片 | `#10171D` / `#151E25` / `#18222A` |
| 輸入框背景 | `#0C1318` |
| 線條 / 較亮的線條 | `#24323C` / `#2F414D` |
| 主要文字 / 次要 / 弱化 / 最弱 | `#E8EFF3` / `#B4C3CD` / `#8195A3` / `#5F7280` |
| 冰藍（重點、選中狀態） | `#8FD3E8`，底色 `#14303A`，邊框 `#3C6F7E` |
| 薄荷綠（主要按鈕、完成狀態） | `#A3F6BD`，按鈕上的字 `#13301F` |
| 警告 | `#F2C46D`，底色 `#2E2614` |
| 危險 | `#FF9E94`，底色 `#341B19` |

**字型**：Inter。面板標題 20 Bold；步驟標題 13 Semi Bold；內文 12–13；說明文字 10.5–11；分類標籤 10 Semi Bold，字距 1.5。

**版面**：頂欄高 56；Create 頁三欄 = 工作流程清單 264 + 設定面板 392 + 畫布（填滿剩餘，內距 22/32）。Gallery 頁 = 篩選欄 232 + 網格（卡片寬 182，間距 12/14）+ 詳細面板 360。

**圓角**：按鈕、輸入框 8；卡片、圖片槽 10；畫布 14；對話框 16。

## 6. 已知的弱點（建議優先處理）

1. **設定面板在 900 px 高的螢幕上幾乎塞滿。** 畫面 01 展開 Advanced 後已經到底，也沒有任何可以捲動的提示。
2. **可及性不足**：最弱的文字色 `#5F7280` 配面板底色，對比大約只有 3:1；很多說明文字只有 10–10.5 px；停用中的按鈕對比偏低。
3. **工作流程清單資訊太密**：每一項有名稱、說明、Needs 三行，7 項加起來很擠。
4. **圖示是 Unicode 符號**（✦ ◈ ⧉ ◎ ✎ ◐ ⤢），風格不一致，有些字型會缺字。建議換成一套線條圖示（例如 Lucide）。
5. **沒有 components 或 variables**：同一種元件（按鈕、chip、輸入框、步驟標頭）在各畫面是分開畫的，改一處不會同步。
6. **畫布空白狀態佔了大量空間，但資訊很少**（畫面 01、02）。
7. **Gallery 滑鼠移上去才出現的動作列太小**，詳細面板的次要按鈕也偏擠。
8. 缺少的狀態：錯誤、引擎離線、記憶體不足的警告、窄螢幕（目前的 CSS 在 1000 px 和 720 px 有斷點）。

## 7. 如何驗證

- 每張畫面都對照第 4 節的規則：參數範圍、鎖住的項目、Needs、不出現 Video 分頁。
- 文字對比要達到 WCAG AA：一般文字 4.5:1，大字 3:1。
- 在 1440 × 900 的畫面內，設定面板不能把重要按鈕擠出畫面外。
- 改動說明要寫清楚對應到哪個 node，方便回頭實作進 `ui/image_studio.*`。
