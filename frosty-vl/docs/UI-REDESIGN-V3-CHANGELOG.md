# Frosty Image Studio UI Redesign — v3 Optimization Changelog

2026-12-16 · Completed directly in Figma (`Frosty Studio`, key `nPyhnEAmSBEJNBRLhy1sY6`)

> **v2 untouched:** Section `Frosty Studio Redesign v2` (`2:2`) was left completely intact. All v3 work lives in a new section **`Frosty Studio Redesign v3`** (`2:1555`) positioned below v2 (`y = 1260`), alongside a new **`Frosty Tokens v3`** Figma Variable Collection (`VariableCollectionId:2:1530`).

---

## 1. Figma Section & Node Map (`Frosty Studio Redesign v3`)

| # | Frame | Figma Node ID | Dimensions | Summary |
| --- | --- | --- | --- | --- |
| 00 | `00 · Component Kit & Tokens (v3)` | `2:3725` | 3040 × 540 | 24 variable-bound WCAG AA color tokens (`Frosty Tokens v3`), 13 Lucide SVG icon components, 7 Variant Component Sets (`Button`, `Workflow Item`, `Step Header`, `Engine Status Pill`, `Language Switcher`, `Option Chip`, `Notice Banner`), plus composed `Settings / Sticky Footer` and `Chrome / Top Bar` |
| 01 | `01 · Text to image (v3)` | `2:1710` | 1440 × 900 | Sticky bottom CTA footer + visible scrollbar thumb, unified 1-box Turbo lock banner, 2-line sidebar with Needs pills, Quick Start preset empty canvas |
| 02 | `02 · Workflow intro (Inpaint) (v3)` | `2:1923` | 1440 × 900 | Lightweight flat dark scrim (no `backdrop-filter`), elevated `ⓘ` reopen callout, 12px high-contrast 2-column spec card |
| 03 | `03 · Edit & combine (v3)` | `2:2094` | 1440 × 900 | Drag handles (`⋮⋮`), unified Ice Blue `image 1–3` badges matching prompt Insert chips, sticky `Apply edit ⌘ ↵` footer |
| 04 | `04 · Inpaint (painting) (v3)` | `2:2296` | 1440 × 900 | Accessible high-contrast `Still needed: prompt` CTA (`#C6D5E0` + amber dot), amber focus ring on missing Step 3 prompt, larger 44px floating brush bar |
| 05 | `05 · Upscale ×2 (over limit) (v3)` | `2:2486` | 1440 × 900 | Dynamic `SeedVR2 3B` top-bar pill, solid amber 1-click `Shrink to 1254 × 836` CTA, upgraded M1 Pro benchmark note & pixel meter |
| 06 | `06 · Rendering + result (v3)` | `2:2656` | 1440 × 900 | Clear 5-stage progress pipeline (`Queued → Encode → Sample → Decode → Save`), live 12.4/16 GB memory bar, 34px next-step actions, non-blocking Gallery toast |
| 07 | `07 · Gallery (own page) (v3)` | `2:2833` | 1440 × 900 | Larger 34px card hover action bar (`Edit` / `×2` / `Trash`), 20×20 checkboxes, 2-tier Details panel action grid (`Reuse settings` + `Edit this` over 2×2 secondary grid) |
| 08 | `08 · Error & engine offline (v3 · NEW)` | `2:3527` | 1440 × 900 | **NEW:** Pixel-aligned with 01–07; top-bar `Memory 14.8 / 16 GB` warning & `ComfyUI engine Offline` pill, preserved Step 1/2/3 settings (`2K High RAM` amber state), `Still needed: ComfyUI engine online` CTA, Engine Offline + OOM Decode recovery cards |
| 09 | `09 · Narrow viewport 720px (v3 · NEW)` | `2:3159` | 720 × 900 | **NEW:** Responsive 720px layout matching CSS breakpoint — collapses sidebar to top workflow dropdown + `Controls / Canvas` segmented switcher + sticky bottom CTA bar |
| 10 | `10 · Text to image · 繁體中文 i18n (v3 · NEW)` | `2:3311` | 1440 × 900 | **NEW:** Full Traditional Chinese (`zh-Hant`) i18n reference verifying `EN \| 繁中` top-bar switcher, PingFang TC typography, and zero text clipping across 264px/392px columns |
| 11 | `11 · Transparent image (v3 · NEW)` | `3:4012` | 1440 × 900 | **NEW:** Transparent PNG workflow with dark checkerboard preview and `Checker \| Dark \| Light` alpha edge inspection toggle |
| 12 | `12 · Mark up (v3 · NEW)` | `3:4392` | 1440 × 900 | **NEW:** Mark up workflow with 44px floating `Circle / Arrow / Pen` toolbar, 3 high-contrast annotation colors, and coral circle+arrow overlay |
| 13 | `13 · Remove background (v3 · NEW)` | `3:4572` | 1440 × 900 | **NEW:** Remove background workflow with focused `Subject to keep` input (per Section 4 rule #1) and interactive Split Before/After checkerboard compare |
| 14 | `14 · Gallery · Trash view (v3 · NEW)` | `3:4832` | 1440 × 900 | **NEW:** Dedicated Trash view in `/image/gallery` showing local disk usage, `Restore all`, `Empty Trash`, per-card Restore/Delete, and borderless Details panel |

Each screen in Figma also has a dedicated `Notes · ...` annotation card directly underneath (`y = 1544`).

---

### Shared Figma Component Sets (`00 · Component Kit & Tokens (v3)` · `2:3725`)

All fills, strokes, and text colors are bound to `Frosty Tokens v3` Figma Variables (`VariableCollectionId:2:1530`):

| Component / Set | Node ID | Variants / Composition |
| --- | --- | --- |
| `Button` | `2:3892` | `Primary Ready`, `Primary Still Needed`, `Rendering`, `Secondary`, `Ice Accent`, `Danger` |
| `Workflow Item` | `2:3909` | `Default` (2-line + pill), `Active` (left ice bar + Needs line) |
| `Step Header` | `2:3927` | `Done`, `Pending`, `Warning` |
| `Engine Status Pill` | `2:3941` | `Ready`, `Busy`, `Offline` |
| `Language Switcher (i18n)` | `2:3951` | `EN`, `繁中` |
| `Option Chip` | `2:3962` | `Default`, `Active`, `Warning` |
| `Notice Banner` | `2:3986` | `Info`, `Warning`, `Danger` |
| `Settings / Sticky Footer` | `2:3988` | Composed with `Button` instance + run summary |
| `Chrome / Top Bar` | `2:3994` | Composed with `Language Switcher` + `Engine Status Pill` instances |

---

## 2. System-Wide Upgrades (Ready for `ui/image_studio.css`)

### A. WCAG AA Color Tokens (`Frosty Tokens v3`)

Replaces low-contrast `#5F7280` (~3:1) and `#8195A3` with WCAG AA verified values (≥ 4.5:1 on `#10171D` / `#18222A`):

```css
:root {
  --bg-page: #0B1014;
  --bg-panel: #10171D;
  --bg-subpanel: #151E25;
  --bg-card: #18222A;
  --bg-input: #0C1318;
  --bg-disabled: #1D2933;

  --border-default: #24323C;
  --border-strong: #364A59;
  --border-disabled: #3D5161;

  --text-primary: #EDF3F7;   /* ~12.8:1 on #18222A */
  --text-secondary: #BDCCD6; /* ~8.4:1  on #18222A */
  --text-muted: #8FA5B5;     /* ~5.3:1  on #18222A (replaces #5F7280 & #8195A3) */
  --text-label: #95ABB9;     /* ~5.7:1  on #18222A */

  --accent-ice: #8FD3E8;
  --accent-ice-bg: #132E38;
  --accent-ice-border: #3F7687;

  --accent-mint: #9EF2BA;
  --accent-mint-text: #0D2618; /* ~11.5:1 on #9EF2BA */

  --status-warn: #F5CA73;
  --status-warn-bg: #2B2312;
  --status-warn-border: #5C4A22;

  --status-danger: #FFA399;
  --status-danger-bg: #331B1A;
  --status-danger-border: #693430;
}
```

### B. Typography & Hit-Target Floors
- Minimum body / helper / metadata font size raised from `10–10.5px` → **`12px`**.
- Minimum uppercase section label / pill badge raised to **`11px SemiBold`** (only compact right-aligned sidebar pills use `10px Medium` with `#95ABB9`).
- All interactive buttons ≥ `32–36px` tall; primary CTA `42px`; gallery card hover bar `34px`.

### C. Layout & Memory Hygiene (16 GB M1 Pro)
- **Settings panel sticky footer**: Flex column (`overflow-y: auto` on form body + `flex-shrink: 0` sticky footer with `1px solid var(--border-default)` top border and subtle `linear-gradient` scroll fade). Eliminates CTA overflow at `900px` viewport height.
- **No heavy `backdrop-filter: blur()`**: Modal scrims use flat `rgba(6, 10, 13, 0.72)`.
- **Inline Lucide SVG icons (`1.75px` stroke)** replace inconsistent Unicode glyphs (`✦ ◈ ⧉ ◎ ✎ ◐ ⤢`), avoiding missing-font issues while adding < 3 KB total inline SVG.

---

## 3. Rules Verification Checklist (Handoff Section 4)
- [x] Model parameter ranges strictly preserved (Qwen 2.1 Turbo: `384/512/1K/2K`, default `512`, 7 aspect ratios, custom ≥16px, steps min 1 / default 6, 1–4 sequential images, seed `0–2⁶³−1`, guidance locked at 1, no negative prompt, ref detail `256/512/1024`, DWM experimental `0–2`; SeedVR2 3B: 1 image ≤ 1,048,576 px, fixed ×2, no prompt/steps/seed).
- [x] Explicit 7-workflow selection grouped into Create / Edit / Enhance. **Changed 2026-12-17:** Text to image is the automatic mode: optional reference images (≤16) send it as an edit, with the size shown read-only from image 1. The CTA stays "Generate". No other workflow switches automatically.
- [x] Per-workflow intro modal with `Don’t show this intro again` and `ⓘ` reopen button.
- [x] Gallery remains its own full-width page (`/image/gallery`); no gallery strip on Create page.
- [x] No Video tab anywhere.
- [x] Disabled CTAs explicitly state what is missing (`Still needed: prompt`, `Still needed: shrink image to ≤ 1 MP`, `Still needed: ComfyUI engine online`).
- [x] 100% buildable in vanilla HTML/CSS/JS with zero framework overhead.
- [x] **Bilingual EN / 繁體中文 (i18n)** via lightweight `EN | 繁中` top-bar switcher; `⌘ ↵` shortcut preserved.

---

## 4. Bilingual i18n Architecture (`EN` / `zh-Hant`)

Designed for zero-framework vanilla HTML/CSS/JS (`ui/image_studio.html`, `ui/image_studio.js`) with negligible memory overhead:

- **Top-bar switcher:** Compact segmented pill `EN | 繁中` (`88 × 30 px`) positioned left of the Memory gauge on desktop (`1440px`) and left of the Engine pill on narrow viewports (`720px`).
- **Locale detection & persistence:** Read `localStorage.getItem('frosty_lang')`; if unset, default to `zh-Hant` when `navigator.language.startsWith('zh')`, otherwise `en`. Persist on toggle and update `<html lang="en" | "zh-Hant">`.
- **DOM binding:** Use `data-i18n="key"`, `data-i18n-placeholder="key"`, and `data-i18n-title="key"` attributes with a single `t(key, vars)` helper for dynamic strings (e.g. `Still needed: {missing}` / `尚缺：{missing}`, `Rendering image {n} of {total}` / `正在生成第 {n} / {total} 張`).
- **Typography stack:** `'Inter', 'PingFang TC', 'Noto Sans TC', -apple-system, sans-serif`.

### Core Key Glossary (EN ↔ 繁體中文)

| Key | EN | 繁體中文 (`zh-Hant`) |
| --- | --- | --- |
| `nav.create` / `nav.gallery` | `Create` / `Gallery` | `建立` / `圖庫` |
| `status.memory` | `Memory` | `記憶體` |
| `status.ready` / `status.busy` / `status.offline` | `Ready` / `Busy` / `Offline` | `就緒` / `運算中` / `離線` |
| `wf.group.create` / `edit` / `enhance` | `CREATE` / `EDIT` / `ENHANCE` | `建立` / `編輯` / `強化` |
| `wf.t2i.title` | `Text to image` | `文字生圖` |
| `wf.trans.title` | `Transparent image` | `透明背景圖` |
| `wf.edit.title` | `Edit & combine` | `編輯與合成` |
| `wf.inpaint.title` | `Inpaint` | `局部重繪` |
| `wf.markup.title` | `Mark up` | `標記修改` |
| `wf.rmbg.title` | `Remove background` | `移除背景` |
| `wf.upscale.title` | `Upscale ×2` | `放大 ×2` |
| `step.prompt` / `step.size` / `step.advanced` | `Prompt` / `Size` / `Advanced` | `提示詞` / `尺寸` / `進階選項` |
| `cta.generate` | `Generate image` | `生成圖片` |
| `cta.still_needed` | `Still needed: {items}` | `尚缺：{items}` |
| `intro.dont_show` | `Don’t show this intro again` | `不再顯示此介紹` |
| `toast.saved` | `Image {n} saved to Gallery` | `第 {n} 張已儲存至圖庫` |

---

## 5. Implementation Notes (2026-12-17)
- **Button states**: every `.btn-*` variant only sets `--b-bg / --b-bd / --b-fg / --b-bg-h / --b-bd-h / --b-fg-h`; hover, active (1px press) and disabled come from one shared rule. Selected chips, tools, size cards, workflows and filters keep their selected colors on hover.
- **Select**: `ui/ui_select.js` replaces native select popups with a themed button plus listbox. The native `<select>` stays the source of truth.
- **Single-image pick**: Replace opens a From Gallery / Upload file menu. The Gallery picker uses one click (no checkbox or confirm bar) when only one image is needed.
- **Action notices**: a warning notice with a fix has a title, one line and one small `btn-warn` button (over 1 MP → Shrink; low memory → Switch to 1K).
- **Inpaint**: the brush and eraser show a cursor ring at their real size. The mask summary is one slot row in step 2.
- **Dev UI kit**: `/image/dev/ui` (hidden, `noindex`) shows every control in every state on the real stylesheet. Use it to check hover, focus and disabled styles.
- **Icons in buttons**: icon + label everywhere actions are listed (details panel, card hover, selection bar). Groups align icons at the left edge. Edit = ✦ (AI edit), also the Edit & combine workflow icon; Text to image = T; Restore = stacked photos.
- **Adaptive by container**: card hover buttons go icon-only under 230px; quick-start presets become list rows under 460px. Both use container queries, not viewport breakpoints.
- **Tooltip**: `ui/ui_tooltip.js` replaces native `title` popups with a themed `.tooltip` (dark card, 12px, multi-line via `\n`). Delay 350 ms on hover, instant on keyboard focus, none on touch.
- **Status pill**: state and memory in one pill (memory visible on narrow screens too); the model name moved to the tooltip.
- **Selection bar**: one row, count │ primary │ secondary │ ×, sticky above cards (`z-index:10`); picking mode shows only the add action.
- **Removed as noise**: the sidebar's left indicator bar, the "Needs: …" line, the visible model name. The panel title bar and the details header were made shorter (details header sticky, 48px).
- **Result card and Gallery details (2026-12-18)**: row 1 is the primary `Regenerate` (same settings, new seed) plus icon-only Upscale and Download; row 2 is ghost `Edit this` · `Inpaint` (· `Trash` in details). Labels go icon-only under 380px card width. Clicking an image opens a plain black preview with ✕ fixed at the screen's top-right.
- **Open output folder**: a ghost button at the bottom of the Gallery rail calls `POST /gallery/reveal`, which opens only the configured output directory (no path in the request). Hidden unless `/health` lists `reveal_folder`, and on narrow screens.
- **Trash view**: the header keeps only Select; the details panel has one row (`Restore`, `Delete forever`); card actions appear on hover.
- **Adding images**: every entry point (Images drop zone, Add images, Extra references, the canvas "Add images to start") opens one From Gallery / Upload file menu; dropping still works. Extra references use the same drop-zone look.
- **Canvas toolbar**: one row: tools │ colours (Mark up) │ size. Under 600px container width tools go icon-only, under 360px buttons shrink to 28px, under 300px the size number hides. Undo · Redo · Clear sit in a compact bar under the image with the paint caption. Size is per workflow (Inpaint 20, Mark up 10); line width = Size ÷ 2 screen px.
- **Settings preview**: step 2 shows a black-and-white mask thumbnail with a Change/Keep key (Inpaint) or the marked image (Mark up); Mark up adds prompt chips per mark ("+ red circle").
- **Several references**: the canvas shows equal square tiles in a grid with the size under each; the file name is in the tooltip.
- **Run summary**: the line under Generate always shows size · steps · texture; what is missing stays on the button.
- **Phone top bar**: under 480px the status pill shrinks to its coloured dot (details in the tooltip).
- **Lessons**: prefer one shared component (tooltip, select, button variables) over per-screen fixes; check every change at desktop, 800px and 500px in the browser, since the tests can't see layout.
