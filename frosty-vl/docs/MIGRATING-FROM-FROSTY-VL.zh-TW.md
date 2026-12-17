# 從 frosty-vl 搬家到 frosty

[English](MIGRATING-FROM-FROSTY-VL.md) · **繁體中文** · [简体中文](MIGRATING-FROM-FROSTY-VL.zh-CN.md)

[專案總覽](../../README.zh-TW.md) · [macOS Turbo 安裝指南](MACOS-TURBO-SETUP.md)

Frosty Studio 已經從 `frosty-vl` repo 搬到 [`frosty`](https://github.com/nevenhsu/frosty)。
新的 repo **本身就是安裝資料夾**：裡面放啟動器、程式碼（`frosty-vl/`），安裝後還有
`comfyui/` 和 `qwen21-downloads/`。

模型（約 19 GB）和 ComfyUI 只需要**搬過去**，不用重新下載。setup 是用資料夾名稱找它們的，
所以執行 setup 前，要先手動搬移並改名兩個資料夾。

## 搬家前後

```text
搬家前                                   搬家後
<你的資料夾>/                            <你的資料夾>/
├── ComfyUI/                            └── frosty/                  ← 新的 repo
├── frosty-vl/          ← 舊 repo           ├── Frosty Setup.app
├── qwen21-downloads/                       ├── Frosty Studio.app    ← setup 產生
└── start-comfyui-qwen21.command            ├── frosty-vl/           ← 程式碼
                                            ├── comfyui/             ← 原本的 ComfyUI/（改成小寫）
                                            └── qwen21-downloads/    ← 原封不動搬進來
```

## 指令（複製貼上即可）

如果 Frosty Studio 正在執行，先關掉它的終端機視窗。接著把下面整段貼到「終端機」。
第一行請改成放 `ComfyUI`、`frosty-vl`、`qwen21-downloads` 的那個資料夾。

```bash
cd ~/AI   # ← 放 ComfyUI、frosty-vl、qwen21-downloads 的資料夾

# 1. 在舊資料夾旁邊下載新的 repo（它的 git remote 已經是新家）。
git clone https://github.com/nevenhsu/frosty.git frosty

# 2. 把大資料夾搬進去。ComfyUI/ 改名為 comfyui/（小寫）。不會下載任何東西。
mv ComfyUI frosty/comfyui
mv qwen21-downloads frosty/qwen21-downloads

# 3. 搬過 git 沒有追蹤的本機檔案：Python 環境、.env、影片輸出、授權的方向檔。
#    只會搬你有的。
for p in .venv-comfy .venv-mcp .env outputs; do
  [ -e "frosty-vl/$p" ] && mv "frosty-vl/$p" "frosty/frosty-vl/$p"
done
for d in server/data comfyui/data; do
  [ -d "frosty-vl/$d" ] && rsync -a --ignore-existing "frosty-vl/$d/" "frosty/frosty-vl/$d/"
done

# 4. 舊的啟動器移到垃圾桶。
mv start-comfyui-qwen21.command* start-frosty-qwen21.command "Frosty Studio.app" ~/.Trash/ 2>/dev/null

# 5. 執行 setup：它會驗證模型、沿用 ComfyUI，然後加上 Frosty Studio.app。
open "frosty/Frosty Setup.app"
```

## 確認後，再刪掉舊資料夾

setup 的終端機視窗應該會顯示：

- 每個模型都是 `Verified; skipping download.`
- `Existing ComfyUI installation found; reusing its source, environment and settings.`
- `Setup complete.`，而且 `frosty/` 裡出現 `Frosty Studio.app`。

雙擊 `frosty/Frosty Studio.app`，打開 Gallery：你的圖片和垃圾桶都跟著
`comfyui/output/Qwen21` 一起搬過來了。

確認一切正常後，再把舊的 `frosty-vl` 資料夾移到垃圾桶。如果你在那裡有自己的 commit
或修改，先複製過來：新 repo 裡的 `frosty-vl/` 就是同一份程式碼。

## 如果你有自己的 fork

新 clone 的 `origin` 是 `https://github.com/nevenhsu/frosty.git`。要改成推到你自己的 repo：

```bash
cd ~/AI/frosty
git remote set-url origin <你的 fork 網址>
```

## 注意

- **不要改新 repo 裡 `frosty-vl/` 的名稱。** setup 和啟動器都是用這個名稱找它的。
- **模型放在別的地方？** `FVL_QWEN21_MODEL_DIR` 和 `FVL_COMFYUI_DIR` 一樣可以用，
  詳見 [macOS Turbo 安裝指南](MACOS-TURBO-SETUP.md)。
- **漏了第 2 步？** setup 會發現 `frosty/` 旁邊還有舊資料夾，在建立或下載任何東西之前就停下來。
  照上面搬好再執行一次即可。
