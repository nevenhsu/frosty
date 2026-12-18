'use strict';
/* Frosty Image Studio v3 — vanilla JS, no framework.
   Every model range comes from /api/images/health; nothing here invents limits. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child != null && child !== false));
  return node;
};
const icon = name => { const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use'); svg.setAttribute('class', 'ic'); use.setAttribute('href', '#ic-' + name); svg.append(use); return svg; };

/* ---------------- i18n ---------------- */
const LANGS = ['en', 'zh-Hant', 'zh-Hans'];
const LANG_SHORT = {en: 'EN', 'zh-Hant': '繁中', 'zh-Hans': '简中'};
let lang = (() => {
  try { const saved = localStorage.getItem('frosty_lang'); if (LANGS.includes(saved)) return saved; } catch {}
  const nav = String(navigator.language || '').toLowerCase();
  if (!nav.startsWith('zh')) return 'en';
  return /hans|-cn|-sg|-my/.test(nav) ? 'zh-Hans' : 'zh-Hant';
})();
function t(key, vars = {}) {
  let value = I18N[lang]?.[key] ?? I18N.en[key];
  if (value == null) return key;
  if (typeof value !== 'string') return value;
  return value.replace(/\{(\w+)\}/g, (match, name) => vars[name] != null ? String(vars[name]) : match);
}
const list = items => items.join(t('list.sep'));
function applyI18n(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
  for (const node of root.querySelectorAll('[data-i18n-title]')) { node.title = t(node.dataset.i18nTitle); node.setAttribute('aria-label', node.title); }
  for (const node of root.querySelectorAll('[data-i18n-aria]')) node.setAttribute('aria-label', t(node.dataset.i18nAria));
}
function setLang(next) {
  if (!LANGS.includes(next)) return;
  lang = next;
  try { localStorage.setItem('frosty_lang', next); } catch {}
  syncLangMenu();
  applyI18n();
  render();
  if (!$('#intro').hidden) renderIntro();
}

/* ---------------- Workflows ---------------- */
const WORKFLOWS = [
  // Text to image is the automatic mode: with references it runs as an edit/compose.
  {id: 't2i', mode: 'generate', group: 'create', icon: 'type', cap: 'text_to_image', images: 'many', optionalImages: true, pill: 'pill.prompt', cta: 'cta.generate'},
  {id: 'trans', mode: 'transparent', group: 'create', icon: 'layers', cap: 'transparent_png', images: 1, optionalImages: true, pill: 'pill.prompt', cta: 'cta.generate'},
  {id: 'edit', mode: 'edit', group: 'edit', icon: 'sparkle', cap: 'image_edit', images: 'many', pill: 'pill.edit', cta: 'cta.apply'},
  {id: 'inpaint', mode: 'masked', group: 'edit', icon: 'brush', cap: 'mask_edit', images: 'masked', pill: 'pill.inpaint', cta: 'cta.apply'},
  {id: 'markup', mode: 'annotate', group: 'edit', icon: 'pen-tool', cap: 'annotation_edit', images: 1, pill: 'pill.one', cta: 'cta.apply'},
  {id: 'rmbg', mode: 'extract', group: 'edit', icon: 'scissors', cap: 'subject_extraction', images: 1, pill: 'pill.one', cta: 'cta.rmbg'},
  {id: 'upscale', mode: 'upscale', group: 'enhance', icon: 'upscale', cap: 'upscale', images: 1, pill: 'pill.mp', cta: 'cta.upscale'},
];
const WF = Object.fromEntries(WORKFLOWS.map(w => [w.id, w]));
const STEPS = {
  t2i: ['prompt', 'source', 'size', 'advanced'],
  trans: ['prompt', 'source', 'size', 'advanced'],
  edit: ['source', 'prompt', 'advanced'],
  inpaint: ['source', 'paint', 'prompt', 'extra', 'advanced'],
  markup: ['source', 'paint', 'prompt', 'advanced'],
  rmbg: ['source', 'subject', 'advanced'],
  upscale: ['source', 'output'],
};
const MODE_TO_WF = {generate: 't2i', transparent: 'trans', edit: 'edit', masked: 'inpaint', annotate: 'markup', extract: 'rmbg', upscale: 'upscale'};
const wfOfItem = item => MODE_TO_WF[item.mode] || (item.mode === 'auto' && item.reference_count ? 'edit' : 't2i');

const RATIOS = {'1:1': [2048, 2048], '4:3': [2400, 1792], '3:4': [1792, 2400], '3:2': [2528, 1696], '2:3': [1696, 2528], '16:9': [2752, 1536], '9:16': [1536, 2752]};
const SIZE_LABEL = {384: '384', 512: '512', 1024: '1K', 2048: '2K'};
const MARK_COLORS = [['coral', '#FF6B5E'], ['amber', '#FFC94D'], ['ice', '#5CC8F0']];
// How the prompt names a mark (English, like "image 1": the model reads it): colour word + shape word.
const MARK_WORDS = {'#FF6B5E': 'red', '#FFC94D': 'yellow', '#5CC8F0': 'blue', circle: 'circle', arrow: 'arrow', pen: 'line'};
const PRESETS = [
  {key: 'preset.greenhouse', img: 'preset_greenhouse', ratio: '1:1', colors: ['#24505E', '#E09A55'], prompt: 'A tiny greenhouse on a floating island, misty pines below, warm amber windows, dreamlike photography'},
  {key: 'preset.fox', img: 'preset_fox', ratio: '4:3', colors: ['#2E3D4A', '#7DB8D4'], prompt: 'A sculptural chrome fox on a pale blue plinth, soft studio light, editorial product photograph'},
  {key: 'preset.poster', img: 'preset_poster', pos: 'center 25%', ratio: '3:4', colors: ['#5A2A24', '#E8B865'], prompt: 'A bold graphic poster reading MAKE SOMETHING NEW, white typography on deep cobalt blue, clean Swiss design'},
];

const state = {
  wf: 't2i', page: 'create',
  health: null, reachable: null, ready: false, loading: false, healthError: '', capabilities: null, controls: {},
  controlsInitialized: false, enhancementReady: false, dwmEnabled: false, dwmInitialized: false, dwmTouched: false,
  refs: [], refsVersion: 0, ratio: '1:1', resolution: 512, fileTarget: 'source',
  job: null, jobMeta: null, jobKind: 'image', results: [], lastError: null, enhancement: null, inputVersion: 0, submittedVersion: -1,
  tool: {inpaint: 'brush', markup: 'circle'}, size: {inpaint: 20, markup: 10}, color: MARK_COLORS[0][1], painted: 0, marks: 0, markLog: [], paintRef: null, undo: [], redo: [],
  memory: null, nextHealthAt: 0, introSeen: new Set(),
};

/* ---------------- Utilities ---------------- */
function controls() { return state.controls || {}; }
// Scales and their source limits come from /health; older engines report one fixed scale.
function upscaleScales() {
  const u = controls().upscale || {}, list = Array.isArray(u.scales) ? u.scales.filter(x => Number(x.scale) >= 2 && Number(x.max_source_pixels) > 0) : [];
  return list.length ? list.map(x => ({scale: Number(x.scale), limit: Number(x.max_source_pixels)}))
    : [{scale: Number(u.scale) || 2, limit: Number(u.max_source_pixels) || 0}];
}
function upscaleScale() { const list = upscaleScales(); return (list.find(x => x.scale === state.upScale) || list.find(x => x.scale === Number(controls().upscale?.scale)) || list[0]).scale; }
function maxPixels() { return upscaleScales().find(x => x.scale === upscaleScale())?.limit || 0; }
function upscaleChoices() { return upscaleScales().map(x => '×' + x.scale).join(' / '); }
function upscaleLimits() { return upscaleScales().map(x => `×${x.scale} ≤ ${megapixels(x.limit)} MP`).join(' · '); }
function megapixels(px) { return (px / 1048576).toFixed(2).replace(/\.?0+$/, '') || '0'; }
function limitMp() { return maxPixels() ? megapixels(maxPixels()) : '1'; }
function maxRefs() { const value = Number(controls().max_references); return value > 0 ? value : 16; }
function refLimit(wfId = state.wf) {
  const wf = WF[wfId];
  if (wf.images === 'many') return maxRefs();
  if (wf.images === 'masked') { const value = Number(controls().max_references_by_mode?.masked); return value > 0 ? value : Math.max(1, maxRefs() - 1); }
  return wf.images;
}
function maxImagesPerRun() { const value = Number(controls().max_images ?? controls().images?.max); return value > 0 ? value : 4; }
function resolutions() { const list = Array.isArray(controls().resolutions) ? controls().resolutions.map(Number).filter(v => v > 0) : []; return list.length ? list : [384, 512, 1024, 2048]; }
function usesRefs(wfId = state.wf) { return WF[wfId].images !== 0 && state.refs.length > 0; }
function sizeFollowsReference() { return usesRefs() && Number(controls().edit_reference_resolution) > 0; }
// Edits take the first reference's shape at about edit_reference_resolution² pixels, sides rounded to 32
// (ComfyUI TextEncodeQwenImage21).
function referenceOutputSize() {
  const ref = state.refs[0], r = Number(controls().edit_reference_resolution);
  if (!ref || !(r > 0)) return [ref?.width, ref?.height];
  const ratio = ref.width / ref.height, side = x => Math.max(32, Math.round(x / 32) * 32);
  return [side(Math.sqrt(r * r * ratio)), side(Math.sqrt(r * r / ratio))];
}
function customSize() { return $('#custom-size').checked; }
function dimensions(resolution = state.resolution) {
  if (customSize()) return [Number($('#custom-width').value), Number($('#custom-height').value)];
  const scale = resolution / 2048;
  return RATIOS[state.ratio].map(value => Math.round(value * scale / 32) * 32);
}
function memoryHigh() { const m = state.memory; return !!m && m.used_bytes / m.total_bytes >= 0.85; }
function promptText() { return $('#prompt').value.trim(); }
function workflowAvailable(wf) { return !state.capabilities || state.capabilities.has(wf.cap); }
function formError(message = '') { $('#form-error').textContent = message; }
function maskError(message = '') { $('#mask-error').textContent = message; $('#mask-error').hidden = !message; }
function formatBytes(bytes) { return bytes >= 1073741824 ? (bytes / 1073741824).toFixed(1) + ' GB' : (bytes / 1048576).toFixed(1) + ' MB'; }
function formatDuration(seconds) {
  const total = Math.round(Number(seconds) || 0), m = Math.floor(total / 60), sec = total % 60;
  return m ? t('time.min_sec', {m, s: sec}) : t('time.sec', {s: sec});
}
function formatDate(seconds) {
  const date = new Date(seconds * 1000), now = new Date();
  const locale = {en: 'en-US', 'zh-Hant': 'zh-TW', 'zh-Hans': 'zh-CN'}[lang];
  const time = date.toLocaleTimeString(locale, {hour: '2-digit', minute: '2-digit', hour12: false});
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= day) return t('date.today') + ' ' + time;
  if (date.getTime() >= day - 86400000) return t('date.yesterday') + ' ' + time;
  return date.toLocaleDateString(locale, {month: 'short', day: 'numeric'}) + ', ' + time;
}
async function api(path, options = {}) {
  let response;
  try { response = await fetch(path, {cache: 'no-store', ...options}); }
  catch { throw new Error(t('err.network')); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.detail || data.error;
    throw new Error(Array.isArray(detail) ? detail.map(x => x.msg).join('; ') : detail || `HTTP ${response.status}`);
  }
  return data;
}
const postJSON = (path, body) => api(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});

/* ---------------- Images in ---------------- */
function loadImage(url) { return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error(t('err.read'))); image.src = url; }); }
function thumbnailOf(image) {
  const canvas = document.createElement('canvas'), scale = Math.min(1, 96 / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale)); canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
async function readReference(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(t('err.formats'));
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url), canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return {name: file.name, data: canvas.toDataURL('image/png'), thumb: thumbnailOf(image), width: canvas.width, height: canvas.height};
  } finally { URL.revokeObjectURL(url); }
}
let referenceIngestion = Promise.resolve();
function ingest(loader, target = state.fileTarget) {
  referenceIngestion = referenceIngestion.then(async () => {
    const added = await loader();
    if (!added.length) return;
    const limit = refLimit(), wf = WF[state.wf];
    if (typeof target === 'number') state.refs[target] = added[0];
    else if (target === 'replace-all') state.refs = added.slice(0, limit);
    else if (target === 'extra') {
      if (state.refs.length + added.length > limit) throw new Error(t('err.max', {max: limit}));
      state.refs.push(...added);
    } else if (wf.images === 'masked') {
      if (!state.refs.length) state.refs.push(...added.slice(0, 1));
      else state.refs[0] = added[0];
    } else if (wf.images === 'many') {
      if (state.refs.length + added.length > limit) throw new Error(t('err.max', {max: limit}));
      state.refs.push(...added);
    } else state.refs = added.slice(0, 1);
    referencesChanged();
    formError();
  }).catch(error => formError(error.message));
  return referenceIngestion;
}
function addFiles(files, target) { return ingest(async () => { const added = []; for (const file of files) added.push(await readReference(file)); return added; }, target); }
async function fetchGalleryRef(name) {
  const response = await fetch('/api/images/files/' + encodeURIComponent(name));
  if (!response.ok) throw new Error(t('err.gallery_missing'));
  const blob = await response.blob();
  const ref = await readReference(new File([blob], name, {type: blob.type || 'image/png'}));
  ref.galleryName = name;
  return ref;
}
function addGalleryReferences(names, target) { return ingest(async () => { const refs = []; for (const name of names) refs.push(await fetchGalleryRef(name)); return refs; }, target); }
function referencesChanged() { state.refsVersion++; invalidateEnhancement(); render(); }
function removeRef(ref) { const index = state.refs.indexOf(ref); if (index >= 0) { state.refs.splice(index, 1); referencesChanged(); } }

/* ---------------- Missing inputs & CTA ---------------- */
function missingInputs() {
  const wf = WF[state.wf], missing = [], refs = state.refs.length;
  if (wf.images !== 0 && !wf.optionalImages && !refs) missing.push({key: wf.images === 'many' ? 'images' : 'image', step: 'source'});
  if (wf.images !== 0 && refs > refLimit()) missing.push({key: 'fewer', step: 'source'});
  if (state.wf === 'inpaint' && state.painted <= 0) missing.push({key: 'paint', step: refs ? 'paint' : 'source'});
  if (state.wf === 'upscale' && refs && overLimit()) missing.push({key: 'shrink', step: 'source'});
  if (state.wf === 'rmbg' && !$('#subject').value.trim()) missing.push({key: 'subject', step: 'subject'});
  if (STEPS[state.wf].includes('prompt') && !promptText()) missing.push({key: 'prompt', step: 'prompt'});
  if (STEPS[state.wf].includes('size') && !sizeFollowsReference() && customSize()) {
    const [w, h] = dimensions();
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16) missing.push({key: 'size', step: 'size'});
  }
  return missing;
}
const needLabel = m => t('need.' + m.key, {mp: limitMp(), max: refLimit()});
function overLimit() { const ref = state.refs[0], limit = maxPixels(); return !!(ref && limit && ref.width * ref.height > limit); }
function shrinkTarget(ref = state.refs[0]) {
  const limit = maxPixels(), scale = Math.sqrt(limit / (ref.width * ref.height));
  let w = Math.floor(ref.width * scale), h = Math.floor(ref.height * scale);
  while (w * h > limit) { w--; h = Math.floor(ref.height * w / ref.width); }
  return [w, h];
}
function engineOffline() { return state.reachable === false || (!!state.healthError && !state.ready && !state.loading); }

function updateCTA() {
  const button = $('#generate'), label = $('#cta-label'), side = $('#cta-side'), summary = $('#run-summary'), wf = WF[state.wf];
  const missing = missingInputs();
  let mode = 'ready', text = t(wf.cta, {s: upscaleScale()}), sideText = '', summaryText = '';
  if (state.job) {
    mode = 'busy';
    const meta = state.jobMeta || {};
    text = state.jobKind === 'enhance' ? t('cta.enhancing') : state.jobKind === 'upscale' ? t('cta.upscaling')
      : meta.images > 1 && meta.image ? t('cta.rendering', {n: meta.image, total: meta.images}) : t('cta.rendering_one');
    sideText = meta.percent != null ? meta.percent + '%' : '';
  } else if (engineOffline()) {
    mode = 'offline'; text = t('cta.still_needed', {items: t('need.engine')});
  } else if (!state.ready) {
    mode = 'busy'; text = state.loading ? t('cta.loading') : t('cta.connecting');
  } else if (missing.length) {
    mode = 'needed'; text = t('cta.still_needed', {items: list(missing.map(needLabel))});
  }
  button.dataset.state = mode;
  button.setAttribute('aria-disabled', String(mode !== 'ready'));
  label.textContent = text;
  side.replaceChildren(mode === 'ready' ? el('kbd', {text: navigator.platform?.startsWith('Mac') || /Mac/.test(navigator.userAgent) ? '⌘ ↵' : 'Ctrl ↵'}) : sideText);

  if (mode === 'offline') summaryText = t('sum.waiting', {s: Math.max(0, Math.ceil((state.nextHealthAt - Date.now()) / 1000))});
  else if (state.wf === 'upscale') { const px = maxPixels(); summaryText = px ? t('up.limit_summary', {px: px.toLocaleString('en-US'), s: Math.round(Math.sqrt(px))}) : ''; }
  else {
    // Always the settings this run will use; what is missing is already on the button.
    const parts = [];
    if (sizeFollowsReference() || state.wf === 'rmbg' || (wf.images !== 0 && !STEPS[state.wf].includes('size'))) { const [w, h] = sizeFollowsReference() ? referenceOutputSize() : [state.refs[0]?.width, state.refs[0]?.height]; parts.push(state.refs[0] ? t('sum.size', {w, h}) : t('sum.follows')); }
    else { const [w, h] = dimensions(); parts.push(t('sum.size', {w, h})); }
    if (state.wf === 'rmbg' || state.wf === 'trans') parts.push(t('sum.transparent'));
    else parts.push(t('sum.steps', {n: $('#steps').value}));
    if (qualityUsable()) parts.push(t('sum.texture', {v: qualityText(Number($('#quality').value))}));
    const count = Number($('#count').value);
    if (count > 1) parts.push(t('sum.images', {n: count}));
    summaryText = parts.join(' · ');
  }
  summary.textContent = summaryText;
  return {mode, missing};
}

/* ---------------- Rendering: workflow rail ---------------- */
function renderWorkflows() {
  const root = $('#workflow-list'), select = $('#workflow-select');
  const vars = {max: maxRefs(), mp: megapixels(Math.max(...upscaleScales().map(x => x.limit)) || 1048576)};
  root.replaceChildren();
  select.replaceChildren();
  let group = null, optgroup = null;
  for (const wf of WORKFLOWS) {
    if (!workflowAvailable(wf)) continue;
    if (wf.group !== group) {
      if (group) root.append(el('div', {class: 'wf-sep', 'aria-hidden': 'true'}));
      group = wf.group;
      root.append(el('h3', {class: 'wf-group', text: t('wf.group.' + group)}));
      optgroup = el('optgroup', {label: t('wf.group.' + group)}); select.append(optgroup);
    }
    const current = wf.id === state.wf;
    root.append(el('button', {type: 'button', class: 'wf', 'aria-current': String(current), title: t(`wf.${wf.id}.title`), onclick: () => selectWorkflow(wf.id, true)},
      icon(wf.icon), el('span', {class: 'wf-name', text: t(`wf.${wf.id}.title`)}), el('span', {class: 'wf-pill', text: t(wf.pill, vars)}),
      el('span', {class: 'wf-desc', text: t(`wf.${wf.id}.desc`)})));
    optgroup.append(el('option', {value: wf.id, text: t(`wf.${wf.id}.title`), selected: current, 'data-icon': wf.icon}));
  }
}
function selectWorkflow(id, fromUser = false) {
  if (!WF[id]) return;
  const changed = state.wf !== id;
  state.wf = id;
  try { localStorage.setItem('frosty.workflow', id); } catch {}
  if (changed) { invalidateEnhancement(); state.lastError = null; state.ctaTried = false; formError(); }
  render();
  $('#settings-scroll').scrollTop = changed ? 0 : $('#settings-scroll').scrollTop;
  if (fromUser && changed) maybeShowIntro();
}

/* ---------------- Rendering: settings ---------------- */
function setStep(name, {visible = true, done = false, warn = false, missing = false, note = '', noteWarn = false} = {}) {
  const node = $(`[data-step="${name}"]`);
  node.hidden = !visible;
  if (!visible) return;
  node.dataset.state = warn ? 'warn' : done ? 'done' : 'pending';
  node.classList.toggle('missing', missing);
  const badge = node.querySelector('.step-badge');
  badge.replaceChildren(warn ? '!' : String(node.dataset.n || ''));
  const noteNode = node.querySelector('.step-note');
  if (noteNode) { noteNode.textContent = note; noteNode.classList.toggle('warn', noteWarn); }
}
function renderSettings() {
  const wf = WF[state.wf], steps = STEPS[state.wf], missing = missingInputs();
  // Amber focus ring only when one input is left after the others are done (or after a CTA attempt).
  const progressed = state.ctaTried || (WF[state.wf].images !== 0 && state.refs.length > 0);
  const onlyMissing = missing.length === 1 && progressed ? missing[0].step : null;
  $('#wf-title').textContent = t(`wf.${wf.id}.title`);

  // Visible step order and numbers.
  let n = 0;
  for (const name of ['source', 'paint', 'prompt', 'subject', 'extra', 'size', 'output', 'advanced']) {
    const node = $(`[data-step="${name}"]`);
    let visible = steps.includes(name);
    if (name === 'advanced' && state.wf === 'upscale') visible = false;
    node.hidden = !visible;
    if (visible) node.dataset.n = String(++n);
  }
  // Keep DOM order matching the workflow's order. Move nodes only when it differs:
  // moving the section that holds focus drops focus and resets the panel's scroll.
  const body = $('.settings-body'), wanted = steps.map(name => $(`[data-step="${name}"]`)).filter(node => !node.hidden);
  const current = [...body.children].filter(node => node.dataset.step && !node.hidden);
  if (wanted.some((node, i) => current[i] !== node)) for (const node of wanted) body.append(node);
  renumber();

  renderSource(missing, onlyMissing);
  renderPaintStep(onlyMissing);
  // Prompt
  if (steps.includes('prompt')) {
    const ok = !!promptText();
    setStep('prompt', {done: ok, missing: onlyMissing === 'prompt', note: engineOffline() && ok ? t('note.preserved') : t('note.required'), noteWarn: onlyMissing === 'prompt'});
    $('#prompt').placeholder = t('ph.' + state.wf);
    renderInsertChips();
    // Only offered when the engine reports prompt enhancement; ComfyUI engines do not.
    const enhanceVisible = state.enhancementReady && ['t2i', 'trans', 'edit'].includes(state.wf);
    $('#enhance-row').hidden = !enhanceVisible;
    if (!enhanceVisible) $('#enhance-preview').hidden = true;
    $('#enhance').disabled = !state.ready || !state.enhancementReady || !!state.job || !promptText();
    $('#enhance').title = state.enhancementReady ? '' : t('enhance.unavailable');
    $('#auto-enhance').disabled = !state.enhancementReady;
    $('#auto-enhance').closest('label').hidden = !state.enhancementReady;
  }
  if (steps.includes('subject')) {
    const ok = !!$('#subject').value.trim();
    setStep('subject', {done: ok, missing: onlyMissing === 'subject', note: t('note.required'), noteWarn: onlyMissing === 'subject'});
    $('#subject').placeholder = t('ph.subject');
  }
  if (steps.includes('extra')) {
    const extra = state.refs.slice(1), max = Math.max(0, refLimit() - 1);
    setStep('extra', {done: extra.length > 0, note: `${t('note.optional')} · ${t('note.up_to', {max})}`});
    renderSlots($('#extra-slots'), extra, 1);
    $('.extra-add').hidden = !state.refs.length || extra.length >= max;
  }
  renderSizeStep(onlyMissing);
  renderUpscaleStep();
  renderAdvanced();
  updateCTA();
  // Memory warning: only when it matters (2K picked on a crowded machine).
  const showMemory = steps.includes('size') && !sizeFollowsReference() && !customSize() && state.resolution >= 2048 && memoryHigh();
  $('#memory-notice').hidden = !showMemory;
  if (showMemory) $('#memory-notice-title').textContent = t('mem.notice_title', {gb: ((state.memory.total_bytes - state.memory.used_bytes) / 1073741824).toFixed(1)});
  requestAnimationFrame(updateScrollHint);
}
function renumber() {
  let n = 0;
  for (const node of $$('.settings-body > [data-step]')) if (!node.hidden) node.dataset.n = String(++n);
}
function renderSource(missing, onlyMissing) {
  const wf = WF[state.wf];
  if (!STEPS[state.wf].includes('source')) return;
  const limit = refLimit(), refs = state.refs;
  const shown = wf.images === 'many' ? refs : refs.slice(0, 1);
  const titleKey = state.wf === 't2i' ? 'src.refs' : state.wf === 'edit' ? 'src.edit' : state.wf === 'trans' ? 'src.trans' : ['rmbg', 'upscale'].includes(state.wf) ? 'src.source' : 'src.one';
  $('#source-title').textContent = t(titleKey);
  const over = state.wf === 'upscale' && overLimit();
  const tooMany = wf.images !== 'masked' && refs.length > limit;
  let note = wf.optionalImages && !(wf.images === 'many' && refs.length) ? t('note.optional') : wf.images === 'many' ? t('note.count', {n: refs.length, max: limit}) : refs.length ? t('note.count', {n: 1, max: 1}) : t('note.required');
  if (over) note = t('note.over', {mp: limitMp()});
  if (tooMany) note = t('note.too_many', {max: limit});
  setStep('source', {done: !!refs.length && !over && !tooMany, warn: over || tooMany, note, noteWarn: over || tooMany});
  const single = wf.images !== 'many';
  $('#dropzone').hidden = !!shown.length;
  $('#dropzone-label').textContent = t(single ? 'dropzone.one' : 'dropzone.many');
  $('#file-input').multiple = !single;
  renderSlots($('#slots'), shown, 0, {single, badges: ['edit', 't2i'].includes(state.wf), overFrom: wf.images === 'many' ? limit : 1});
  // Background refreshes rebuild the slots; keep an open Replace menu open.
  if (typeof replaceMenuFor === 'number') { const button = $$('#slots [aria-haspopup="menu"]')[replaceMenuFor]; if (button) openReplaceMenu(button, replaceMenuFor, false); else replaceMenuFor = null; }
  // Empty: the drop zone is the way in. With images: Add images (several) or each slot's Replace (one).
  $('#source-actions').hidden = single || !shown.length;
  // At the limit Add images stays visible but disabled, with the reason as a tooltip.
  const full = !single && refs.length >= limit;
  $('#add-images').setAttribute('aria-disabled', String(full));
  $('#add-images').title = full ? t('source.full', {max: limit}) : '';
  // Upscale pixel meter
  const ref = refs[0], px = ref ? ref.width * ref.height : 0, limitPx = maxPixels();
  $('#pixels').hidden = !(state.wf === 'upscale' && ref && limitPx);
  $('#over-limit').hidden = !(state.wf === 'upscale' && over);
  if (state.wf === 'upscale' && ref && limitPx) {
    $('#pixels').classList.toggle('over', over);
    $('#pixels-text').textContent = t('up.limit', {mp: megapixels(px), limit: limitMp()});
    $('#pixels-fill').style.width = Math.min(100, px / limitPx * 100) + '%';
    if (over) {
      const [w, h] = shrinkTarget(), s = upscaleScale();
      $('#over-limit b').textContent = t('up.over_title', {mp: limitMp()});
      $('#over-limit-text').textContent = t('up.over_text', {w, h, ow: w * s, oh: h * s}).replace(/ × /g, '\u00a0×\u00a0'); // keep sizes on one line
      $('#shrink').textContent = t('up.shrink', {w, h});
    }
  }
}
function renderSlots(root, refs, offset, {single = false, badges = offset > 0, overFrom = Infinity} = {}) {
  root.replaceChildren(...refs.map((ref, i) => {
    const index = offset + i;
    const item = el('li', {class: 'slot' + (index >= overFrom ? ' warn' : ''), draggable: badges && refs.length > 1 ? 'true' : null});
    if (badges && refs.length > 1) {
      item.append(el('span', {class: 'slot-grip', 'aria-hidden': 'true'}, icon('grip')));
      item.addEventListener('dragstart', event => { event.dataTransfer.setData('application/x-frosty-ref', String(index)); item.classList.add('dragging'); });
      item.addEventListener('dragend', () => item.classList.remove('dragging'));
      item.addEventListener('dragover', event => { if (event.dataTransfer.types.includes('application/x-frosty-ref')) { event.preventDefault(); item.classList.add('over'); } });
      item.addEventListener('dragleave', () => item.classList.remove('over'));
      item.addEventListener('drop', event => {
        event.preventDefault(); item.classList.remove('over');
        const from = Number(event.dataTransfer.getData('application/x-frosty-ref'));
        if (!Number.isInteger(from) || from === index) return;
        const [moved] = state.refs.splice(from, 1); state.refs.splice(index, 0, moved); referencesChanged();
      });
    }
    const thumb = el('img', {src: ref.thumb || ref.data, alt: '', tabindex: '0', 'aria-label': t('source.preview'), onclick: () => previewRef(ref, index), onkeydown: e => { if (e.key === 'Enter') previewRef(ref, index); }});
    const sub = state.wf === 'upscale' ? `${ref.width} × ${ref.height} · ${megapixels(ref.width * ref.height)} MP` : `${ref.width} × ${ref.height}`;
    item.append(thumb, el('div', {class: 'slot-text'}, el('b', {text: ref.name, title: ref.name}), el('span', {text: sub})));
    if (badges) item.append(el('span', {class: 'img-badge', text: 'image ' + (index + 1)}));
    if (single) item.append(el('button', {type: 'button', class: 'btn btn-sm', text: t('source.replace'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: event => toggleReplaceMenu(event.currentTarget, index)}));
    else item.append(el('button', {type: 'button', class: 'icon-btn', title: t('source.remove'), 'aria-label': `${t('source.remove')} image ${index + 1}`, onclick: () => removeRef(ref)}, icon('x')));
    return item;
  }));
}
function renderInsertChips() {
  const root = $('#insert-chips');
  // Mark up: one chip per kind of mark drawn ("+ red circle" inserts "the red circle").
  if (state.wf === 'markup') {
    root.replaceChildren(...(state.marks > 0 ? state.markLog : []).map(mark => el('button', {type: 'button', class: 'chip', text: '+ ' + mark, onclick: () => insertAtCursor($('#prompt'), 'the ' + mark)})));
    return;
  }
  const show = ['edit', 't2i'].includes(state.wf) && state.refs.length > 1 || state.wf === 'inpaint' && state.refs.length > 1;
  root.replaceChildren(...(show ? state.refs.slice(0, refLimit()).map((_, i) => el('button', {type: 'button', class: 'chip', text: t('insert', {n: i + 1}), onclick: () => insertAtCursor($('#prompt'), `image ${i + 1}`)})) : []));
}
function insertAtCursor(field, text) {
  const start = field.selectionStart ?? field.value.length, end = field.selectionEnd ?? start;
  const before = field.value.slice(0, start), after = field.value.slice(end);
  const pad = before && !/\s$/.test(before) ? ' ' : '';
  field.value = before + pad + text + (after && !/^\s/.test(after) ? ' ' : '') + after;
  const caret = (before + pad + text).length;
  field.focus(); field.setSelectionRange(caret, caret);
  field.dispatchEvent(new Event('input', {bubbles: true}));
}
function renderPaintStep(onlyMissing) {
  // Lives in Advanced, so it must hide even for workflows that have no paint step.
  $('#preserve-row').hidden = state.wf !== 'inpaint';
  if (!STEPS[state.wf].includes('paint')) return;
  const inpaint = state.wf === 'inpaint', hasImage = !!state.refs.length;
  $('#paint-title').textContent = t(inpaint ? 'paint.inpaint' : 'paint.markup');
  const done = inpaint ? state.painted > 0 : state.marks > 0;
  setStep('paint', {done: hasImage && done, missing: onlyMissing === 'paint', note: inpaint ? (state.painted > 0 ? t('note.painted', {p: Math.max(1, Math.round(state.painted * 100))}) : t('note.required')) : t('note.optional'), noteWarn: onlyMissing === 'paint'});
  $('#paint-empty').hidden = hasImage;
  $('#paint-controls').hidden = !hasImage;
  // The tools live on the canvas. Here: a live preview (Inpaint: the black-and-white mask, with upload; Mark up: the marked image).
  $('#mask-key').hidden = !inpaint;
  $('#mask-upload').hidden = !inpaint;
  $('#mask-status').textContent = inpaint ? t(state.painted > 0 ? 'paint.mask_painted' : 'paint.mask_empty') : t(state.marks > 0 ? 'paint.marks_done' : 'paint.marks_empty');
  if (inpaint) drawMaskThumb(); else drawMarkThumb();
}
// Mark up: the image with the marks on top, as the model will see it.
function drawMarkThumb() {
  const thumb = $('#mask-thumb'), image = $('#editor-image');
  if (!paint.width || !image.naturalWidth) return;
  const w = 144, h = Math.max(1, Math.round(w * paint.height / paint.width));
  if (thumb.width !== w || thumb.height !== h) { thumb.width = w; thumb.height = h; }
  const c = thumb.getContext('2d');
  c.clearRect(0, 0, w, h); c.drawImage(image, 0, 0, w, h); c.drawImage(paint, 0, 0, w, h);
}
// Black-and-white copy of the painted mask, the same way the engine reads it (white = change).
function drawMaskThumb() {
  const thumb = $('#mask-thumb'), ref = state.refs[0];
  if (!ref || !paint.width) return;
  const w = 144, h = Math.max(1, Math.round(w * ref.height / ref.width));
  if (thumb.width !== w || thumb.height !== h) { thumb.width = w; thumb.height = h; }
  const c = thumb.getContext('2d');
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); c.drawImage(paint, 0, 0, w, h);
  c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
}
function toolsFor(wfId) { return wfId === 'inpaint' ? [['brush', 'brush'], ['circle', 'circle'], ['eraser', 'eraser']] : [['circle', 'circle'], ['arrow', 'arrow'], ['pen', 'pencil']]; }
function renderTools(root) {
  const current = state.tool[state.wf];
  root.replaceChildren(...toolsFor(state.wf).map(([tool, ic]) => el('button', {type: 'button', class: 'tool', title: t('tool.' + tool), 'aria-pressed': String(current === tool), onclick: () => { state.tool[state.wf] = tool; render(); }},
    icon(ic), el('span', {text: t('tool.' + tool)}))));
}
function renderSizeStep(onlyMissing) {
  if ($('[data-step="size"]').hidden) return;
  // With references the output follows image 1: show the size, read-only.
  const follows = sizeFollowsReference();
  $('#size-locked').hidden = !follows;
  if (follows) {
    const [w, h] = referenceOutputSize();
    setStep('size', {done: true, note: t('size.follows')});
    $('#size-locked-value').textContent = `${w} × ${h}`;
    $('#size-presets').hidden = true; $('#custom-size-fields').hidden = true;
    return;
  }
  const custom = customSize(), [w, h] = dimensions();
  setStep('size', {done: Number.isInteger(w) && w >= 16 && Number.isInteger(h) && h >= 16, missing: onlyMissing === 'size', note: t('note.output', {w, h})});
  $('#ratio-chips').replaceChildren(...Object.keys(RATIOS).map(ratio => el('button', {type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(!custom && state.ratio === ratio), disabled: custom, text: ratio, onclick: () => { state.ratio = ratio; render(); }})));
  const high = memoryHigh(), defaultRes = Number(controls().resolution_default);
  $('#size-cards').replaceChildren(...resolutions().map(res => {
    const label = res >= 2048 && high ? t('size.high_ram') : res === defaultRes && res !== 1024 ? t('size.default') : t('size.' + res) !== 'size.' + res ? t('size.' + res) : '';
    return el('button', {type: 'button', class: 'size-card' + (res >= 2048 && high ? ' warn' : ''), role: 'radio', 'aria-checked': String(!custom && state.resolution === res), disabled: custom, onclick: () => { state.resolution = res; render(); }},
      el('b', {text: SIZE_LABEL[res] || String(res)}), el('span', {text: label}));
  }));
  $('#custom-size-fields').hidden = !custom;
  $('#size-presets').hidden = custom;
}
function renderUpscaleStep() {
  if (state.wf !== 'upscale') return;
  const ref = state.refs[0], s = upscaleScale(), scales = upscaleScales();
  setStep('output', {done: !!ref && !overLimit(), note: scales.length > 1 ? t('up.scale_note', {w: Math.round(Math.sqrt(maxPixels())), h: Math.round(Math.sqrt(maxPixels()))}) : t('up.fixed', {s})});
  $('#upscale-scales').hidden = scales.length < 2;
  $('#upscale-scales').replaceChildren(...scales.map(x => el('button', {type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(x.scale === s),
    text: '×' + x.scale, onclick: () => { state.upScale = x.scale; render(); }})));
  $('#upscale-spec').hidden = !ref;
  if (!ref) return;
  const [sw, sh] = overLimit() ? shrinkTarget() : [ref.width, ref.height];
  // Time follows output pixels: about 7 min for a 4 MP result on a 16 GB Mac.
  const minutes = Math.max(1, Math.round(7 * sw * sh * s * s / 4194304));
  $('#upscale-spec').replaceChildren(
    el('dt', {text: t(overLimit() ? 'up.after_shrink' : 'up.source')}), el('dd', {text: `${sw} × ${sh}`}),
    el('dt', {text: t('up.output', {s})}), el('dd', {class: 'ice', text: `${sw * s} × ${sh * s}`}),
    el('dt', {text: t('up.time')}), el('dd', {text: t('up.minutes', {n: minutes})}));
}
/* ---------------- Realistic texture (Quality LoRA strength; 0 = off) ---------------- */
const QUALITY_STOPS = [[0, 'adv.quality_off'], [0.5, 'adv.quality_light'], [1, 'adv.quality_default'], [1.5, 'adv.quality_strong']];
function qualityControl() { const q = controls().quality; return q && typeof q === 'object' ? q : null; }
function qualityUsable() { const q = qualityControl(); return !!q && q.available !== false && STEPS[state.wf].includes('advanced'); }
const qualityText = v => v > 0 ? v.toFixed(2) : t('adv.quality_off');
function setQuality(value) {
  const input = $('#quality'), min = Number(input.min), max = Number(input.max), step = Number(input.step) || 0.05;
  const v = Math.min(max, Math.max(min, Math.round(Number(value) / step) * step));
  if (Number.isFinite(v)) input.value = String(Number(v.toFixed(2)));
  renderSettings();
}
function renderQuality() {
  const q = qualityControl(), field = $('#quality-field');
  field.hidden = !q;
  if (!q) return;
  const input = $('#quality'), box = $('#quality-value'), min = Number(input.min), max = Number(input.max) || 1;
  const v = Number(input.value), missing = q.available === false, at = x => `calc(8px + (100% - 16px) * ${(x - min) / (max - min)})`;
  input.disabled = missing; box.hidden = missing;
  $('#quality-missing').hidden = !missing; $('#quality-stops').hidden = missing;
  field.classList.toggle('is-off', v === 0);
  input.style.setProperty('--f', String(missing ? 0 : (v - min) / (max - min)));
  const stops = QUALITY_STOPS.filter(([x]) => x >= min && x <= max);
  input.style.setProperty('--ticks', stops.filter(([x]) => x > min && x < max)
    .map(([x]) => `linear-gradient(rgba(143,165,181,.5),rgba(143,165,181,.5)) calc(${at(x)} - 1px) 50%/2px 8px no-repeat`).join(',') || 'none');
  input.setAttribute('aria-valuetext', qualityText(v));
  if (document.activeElement !== box) box.value = qualityText(v);
  $('#quality-stops').replaceChildren(...stops.map(([x, key], i) => el('button', {type: 'button', tabindex: '-1',
    class: Math.abs(v - x) < 1e-6 ? 'on' : '', style: `left:${i === 0 ? '0' : i === stops.length - 1 ? '100%' : at(x)}`,
    text: t(key), onclick: () => setQuality(x)})));
}

function renderAdvanced() {
  if ($('[data-step="advanced"]').hidden) return;
  const c = controls(), seed = $('#seed').value.trim(), count = Number($('#count').value);
  const parts = [t('adv.steps_n', {n: $('#steps').value})];
  if (count > 1) parts.push(t('adv.images_n', {n: count}));
  parts.push(seed ? t('adv.seed_n', {s: seed}) : t('adv.random'));
  setStep('advanced', {note: parts.join(' · ')});
  $('#seed').placeholder = t('adv.seed_ph');
  renderQuality();
  $('#ref-detail-field').hidden = !(c.reference_resolution && usesRefs());
  $('#kv-row').hidden = !(c.kv_cache && usesRefs());
  $('#dwm-field').hidden = !state.dwmEnabled;
  const guidance = c.guidance || {}, locked = guidance.min != null && guidance.max != null && guidance.min === guidance.max;
  $('#guidance-field').hidden = locked;
  $('#negative-field').hidden = c.negative_prompt === false;
  const sizeStep = STEPS[state.wf].includes('size') && !sizeFollowsReference();
  $('#custom-size-row').hidden = !sizeStep;
  $('#auto-ratio-row').hidden = !(sizeStep && state.enhancementReady && ['t2i', 'trans'].includes(state.wf));
  $('#count').max = String(maxImagesPerRun());
  // Hide "More options" entirely when it would be empty.
  const more = $('#more-options');
  more.hidden = [...more.children].filter(child => child.tagName !== 'SUMMARY').every(child => child.hidden);
}
function updateScrollHint() {
  const scroll = $('#settings-scroll');
  $('.settings').classList.toggle('can-scroll', scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 4);
}

/* ---------------- Rendering: top bar ---------------- */
function modelLabel() {
  const h = state.health;
  if (!h) return '';
  const name = String(h.model || '').replace(/\s*\(.*\)$/, '');
  return name + (h.profile === 'turbo' && !/turbo/i.test(name) ? ' · Turbo' : '');
}
function renderTopbar() {
  const engine = $('#engine'), offline = engineOffline();
  const busy = !!state.job || (!state.ready && !offline);
  engine.dataset.state = offline ? 'offline' : busy ? 'busy' : 'ready';
  $('#engine-model').textContent = offline ? t('engine.comfy') : state.wf === 'upscale' && state.page === 'create' && controls().upscale
    ? `${controls().upscale.label || 'SeedVR2'} · ${t('engine.upscaler')}` : modelLabel() || 'Qwen Image';
  $('#engine-state').textContent = t(offline ? 'status.offline' : state.reachable === null ? 'status.connecting' : state.job ? 'status.busy' : state.ready ? 'status.ready' : state.loading ? 'status.loading' : 'status.connecting');
  const m = state.memory;
  $('#memory').hidden = !m;
  if (m) {
    const ratio = m.used_bytes / m.total_bytes;
    $('#memory').classList.toggle('warn', ratio >= 0.85);
    $('#memory-fill').style.width = Math.min(100, ratio * 100) + '%';
    $('#memory-text').textContent = `${(m.used_bytes / 1073741824).toFixed(1)} / ${Math.round(m.total_bytes / 1073741824)} GB`;
  }
  // The pill shows state + memory only; the full model name is in the tooltip.
  engine.title = $('#engine-model').textContent + '\n' + [$('#engine-state').textContent, m ? `${t('status.memory')} ${$('#memory-text').textContent}` : ''].filter(Boolean).join(' · ');
  for (const link of $$('.nav [data-route]')) { if (link.dataset.route === state.page) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); }
}

/* ---------------- Rendering: canvas ---------------- */
let renderedSourceKey = '';
function renderCanvas() {
  const wf = WF[state.wf], offline = engineOffline() && !state.job;
  $('#offline-card').hidden = !offline;
  if (offline) {
    $('#offline-details').textContent = state.healthError || t('err.network');
    $('#offline-retry').textContent = state.checking ? t('offline.checking') : t('offline.retry', {s: Math.max(0, Math.ceil((state.nextHealthAt - Date.now()) / 1000))});
  }
  renderErrorCard();
  $('#status-panel').hidden = !state.job;
  const results = state.results.filter(r => r.wf === state.wf);
  const hasResults = results.length > 0;
  const editing = ['inpaint', 'markup'].includes(state.wf) && state.refs.length > 0 && !hasResults && !state.job;
  $('#editor').hidden = !editing;
  if (editing) renderEditor();
  const upscaling = state.wf === 'upscale' && state.refs.length > 0 && !hasResults && !state.job;
  $('#upscale-view').hidden = !upscaling;
  if (upscaling) renderUpscaleView();
  const showSource = ['t2i', 'edit', 'rmbg', 'trans'].includes(state.wf) && state.refs.length > 0 && !hasResults && !state.job;
  $('#source-view').hidden = !showSource;
  if (showSource) renderSourceView();
  const needsImage = wf.images !== 0 && !wf.optionalImages && !state.refs.length && !hasResults && !state.job;
  $('#canvas-drop').hidden = !needsImage || offline;
  $('#canvas-drop-title').textContent = t(wf.images === 'many' ? 'drop.title.many' : 'drop.title.one');
  const quick = ['t2i', 'trans'].includes(state.wf) && !showSource && !hasResults && !state.job && !offline && !state.lastError;
  $('#quick-start').hidden = !quick;
  if (quick) renderPresets();
  renderResults(results);
}
function renderPresets() {
  const steps = controls().steps?.default ?? $('#steps').value, res = resolutions().includes(1024) ? 1024 : state.resolution;
  $('#presets').replaceChildren(...PRESETS.map(preset => el('button', {type: 'button', class: 'preset', onclick: () => applyPreset(preset, res)},
    // Real renders of each preset prompt (ui/intro/preset_*.webp); the gradient shows while it loads.
    el('i', {style: `background:linear-gradient(135deg,${preset.colors[0]},${preset.colors[1]})`}, el('img', {src: `/intro/${preset.img}.webp`, alt: '', loading: 'lazy', decoding: 'async', style: preset.pos ? `object-position:${preset.pos}` : null})),
    el('div', {}, el('b', {text: t(preset.key)}), el('span', {text: t('preset.meta', {size: SIZE_LABEL[res] || res, ratio: preset.ratio, steps})})))));
}
function applyPreset(preset, res) {
  $('#prompt').value = preset.prompt;
  state.ratio = preset.ratio; state.resolution = res;
  $('#custom-size').checked = false;
  invalidateEnhancement();
  render();
  if (document.body.dataset.pane === 'canvas') setPane('controls');
  $('#prompt').focus();
}
function renderSourceView() {
  const key = `${state.wf}:${state.refsVersion}`;
  if (renderedSourceKey === key) return;
  renderedSourceKey = key;
  const root = $('#source-view'), refs = ['edit', 't2i'].includes(state.wf) ? state.refs : state.refs.slice(0, 1);
  const multi = refs.length > 1;
  root.classList.toggle('multi', multi);
  // With several images the caption is just the size; the file name stays in the tooltip.
  root.replaceChildren(...refs.map((ref, i) => el('figure', {title: multi ? ref.name : null},
    el('img', {src: ref.data, alt: ref.name, class: 'checker', decoding: 'async'}),
    ['edit', 't2i'].includes(state.wf) ? el('span', {class: 'img-badge', text: 'image ' + (i + 1)}) : null,
    el('figcaption', {text: multi ? `${ref.width} × ${ref.height}` : `${ref.name} · ${ref.width} × ${ref.height}`}))));
}
function renderUpscaleView() {
  const ref = state.refs[0], over = overLimit(), [w, h] = over ? shrinkTarget() : [ref.width, ref.height], s = upscaleScale();
  if ($('#up-source-img').dataset.key !== String(state.refsVersion)) { $('#up-source-img').src = ref.thumb && ref.width * ref.height > 4e6 ? ref.thumb : ref.data; $('#up-source-img').dataset.key = String(state.refsVersion); }
  $('#upscale-view').classList.toggle('over', over);
  $('#up-source-size').textContent = `${w} × ${h}`;
  $('#up-source-note').textContent = over ? t('up.will_shrink', {w, h}) : t('up.within');
  $('#up-output-size').textContent = `${w * s} × ${h * s}`;
  $('#up-scale').textContent = '×' + s;
  const stage = $('#up-output-box');
  stage.style.setProperty('--ratio', `${w} / ${h}`); stage.style.setProperty('--rw', String(w / h)); stage.style.setProperty('--s', String(s));
}
function renderErrorCard() {
  const error = state.lastError && state.lastError.wf === state.wf && !state.job && !engineOffline() ? state.lastError : null;
  $('#error-card').hidden = !error;
  if (!error) return;
  const smaller = error.oom ? resolutions().filter(r => r < error.resolution).pop() : null;
  $('#error-title').textContent = error.oom ? t(error.resolution >= 2048 ? 'error.oom_title_2k' : 'error.oom_title') : t('error.title');
  $('#error-body').textContent = error.oom ? t('error.oom_body') : t('error.body');
  $('#error-details').textContent = error.message;
  const retrySmaller = $('#retry-smaller');
  retrySmaller.hidden = !(smaller && error.sized);
  if (smaller) { const [w, h] = dimensions(smaller); retrySmaller.textContent = t('error.retry_smaller', {label: SIZE_LABEL[smaller] || smaller, w, h}); retrySmaller.dataset.res = String(smaller); }
  $('#retry').textContent = t(error.oom ? 'error.retry_as_is' : 'error.retry');
  $('#error-foot').textContent = error.oom && error.sized ? t('error.oom_foot') : '';
}

/* ---------------- Results ---------------- */
function renderResults(results) {
  const root = $('#results');
  const key = results.map(r => r.id).join('|') + ':' + lang + ':' + state.wf;
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  root.replaceChildren();
  for (const result of results) result.outputs.forEach((output, i) => root.append(resultCard(output, i, result)));
}
function resultCard(output, index, result) {
  const transparent = ['trans', 'rmbg'].includes(result.wf);
  const url = '/api/images/files/' + encodeURIComponent(output.name);
  const image = el('img', {src: url, alt: result.prompt || '', decoding: 'async', width: output.width || null, height: output.height || null});
  const caption = [output.width && t('sum.size', {w: output.width, h: output.height}), output.name].filter(Boolean).join(' · ');
  const preview = () => openPreview(url, caption);
  const frame = el('div', {class: 'result-frame checker zoomable', role: 'button', tabindex: '0', 'aria-label': t('source.preview'),
    onclick: preview, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); preview(); } }}, image);
  const top = el('div', {class: 'result-meta'},
    el('b', {text: result.outputs.length > 1 ? t('result.n', {n: index + 1, total: result.outputs.length}) : t('result.one')}),
    result.seconds > 0 ? el('span', {class: 'result-took', text: t('result.took', {t: formatDuration(result.seconds)})}) : null);
  const specs = [output.width && t('sum.size', {w: output.width, h: output.height}), output.seed != null && t('result.seed', {seed: output.seed}),
    result.steps && result.wf !== 'upscale' && t('result.steps', {n: result.steps}),
    result.quality != null && result.wf !== 'upscale' && t('sum.texture', {v: qualityText(result.quality)})].filter(Boolean);
  const specList = el('p', {class: 'result-specs'}, ...specs.map(text => el('span', {text})));
  const card = el('article', {class: 'result', 'data-name': output.name});
  if (result.wf === 'rmbg' && result.source) {
    // Split view: drag the divider to compare original and cutout.
    const original = el('img', {src: result.source, alt: ''});
    const compare = el('div', {class: 'result-frame compare checker'}, el('img', {src: url, alt: result.prompt || '', style: 'visibility:hidden', width: output.width || null, height: output.height || null}),
      el('div', {class: 'compare-top'}, original), el('img', {src: url, alt: '', style: 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;clip-path:inset(0 0 0 var(--split,50%))'}),
      el('span', {class: 'compare-line', 'aria-hidden': 'true'}), el('span', {class: 'compare-tag l', text: t('tag.original')}), el('span', {class: 'compare-tag r', text: t('tag.cutout')}));
    const move = event => { const box = compare.getBoundingClientRect(); compare.style.setProperty('--split', Math.min(100, Math.max(0, (event.clientX - box.left) / box.width * 100)) + '%'); };
    compare.addEventListener('pointerdown', event => { compare.setPointerCapture(event.pointerId); move(event); compare.onpointermove = move; });
    compare.addEventListener('pointerup', () => { compare.onpointermove = null; });
    const views = el('div', {class: 'view-switch', role: 'group'});
    const setView = split => { compare.hidden = !split; frame.hidden = split; for (const b of views.children) b.setAttribute('aria-pressed', String((b.dataset.v === 'split') === split)); };
    views.append(el('button', {type: 'button', 'data-v': 'split', text: t('view.split'), onclick: () => setView(true)}), el('button', {type: 'button', 'data-v': 'cutout', text: t('view.cutout'), onclick: () => setView(false)}));
    card.append(views, compare, frame);
    setView(true);
  } else card.append(frame);
  if (transparent) {
    const bg = el('div', {class: 'bg-switch', role: 'group'});
    for (const [value, key] of [['checker', 'bg.checker'], ['dark', 'bg.dark'], ['light', 'bg.light']])
      bg.append(el('button', {type: 'button', 'aria-pressed': String(value === 'checker'), text: t(key), onclick: event => { frame.classList.toggle('bg-dark', value === 'dark'); frame.classList.toggle('bg-light', value === 'light'); for (const b of bg.children) b.setAttribute('aria-pressed', String(b === event.currentTarget)); }}));
    top.append(bg);
  }
  // Row 1: Regenerate · Upscale · Download (the first is primary). Row 2: Edit this · Inpaint (ghost).
  const action = (tag, cls, ic, key, props) => el(tag, {class: 'btn' + (cls ? ' ' + cls : ''), ...props}, icon(ic), el('span', {text: t(key)}));
  const again = ['t2i', 'trans'].includes(result.wf);
  const main = [
    again ? action('button', 'btn-ice', 'dice', 'act.regenerate', {type: 'button', onclick: () => generate()}) : null,
    canUpscale(output) ? action('button', 'result-icon', 'upscale', 'wf.upscale.title', {type: 'button', title: t('wf.upscale.title'), 'aria-label': t('wf.upscale.title'), onclick: () => openWithImage('upscale', output.name)}) : null,
    action('a', (again ? '' : 'btn-ice') + ' result-icon', 'download', transparent ? 'common.download_png' : 'common.download',
      {href: url, download: output.name, title: t(transparent ? 'common.download_png' : 'common.download'), 'aria-label': t(transparent ? 'common.download_png' : 'common.download')})];
  const more = [
    action('button', 'btn-ghost btn-sm', 'sparkle', 'act.edit', {type: 'button', onclick: () => openWithImage('edit', output.name)}),
    workflowAvailable(WF.inpaint) && result.wf !== 'rmbg' ? action('button', 'btn-ghost btn-sm', 'brush', 'wf.inpaint.title', {type: 'button', onclick: () => openWithImage('inpaint', output.name)}) : null];
  const actions = el('div', {class: 'result-actions'}, el('div', {class: 'result-main'}, ...main.filter(Boolean)), el('div', {class: 'result-more'}, ...more.filter(Boolean)));
  card.append(top, specList, actions);
  return card;
}
function canUpscale(item) { return workflowAvailable(WF.upscale) && !!state.capabilities?.has('upscale'); }
async function openWithImage(wfId, name) {
  if (state.page !== 'create') route('create');
  state.results = state.results.filter(r => r.wf !== wfId);
  selectWorkflow(wfId, false);
  await ingest(async () => [await fetchGalleryRef(name)], wfId === 'inpaint' ? 'source' : 'replace-all');
}

/* ---------------- Editor (Inpaint / Mark up) ---------------- */
const paint = $('#paint'), ctx = paint.getContext('2d', {willReadFrequently: true});
let drawing = null;
function renderEditor() {
  const ref = state.refs[0], inpaint = state.wf === 'inpaint';
  if (state.paintRef !== ref || paint.dataset.wf !== state.wf) {
    state.paintRef = ref; paint.dataset.wf = state.wf;
    $('#editor-image').src = ref.data;
    paint.width = ref.width; paint.height = ref.height;
    ctx.clearRect(0, 0, paint.width, paint.height);
    state.painted = 0; state.marks = 0; state.markLog = []; state.undo = []; state.redo = []; maskError();
  }
  $('#editor').dataset.mode = inpaint ? 'masked' : 'annotate';
  renderTools($('#toolbar-tools'));
  $('#toolbar-colors').hidden = $('#colors-sep').hidden = inpaint;
  if (!inpaint) $('#toolbar-colors').replaceChildren(...MARK_COLORS.map(([name, value]) => el('button', {type: 'button', class: 'tool tool-icon tool-swatch', title: t('color.' + name), 'aria-label': t('color.' + name), 'aria-pressed': String(state.color === value), onclick: () => { state.color = value; render(); }},
    el('i', {style: `background:${value}`}))));
  syncCursorMode();
  $('#undo').disabled = !state.undo.length;
  $('#redo').disabled = !state.redo.length;
  $('#clear-paint').disabled = !(inpaint ? state.painted > 0 : state.marks > 0);
  // One slider, a size per workflow: Inpaint starts at 20, Mark up at 10.
  $('#brush-size').value = state.size[state.wf];
  $('#brush-size-value').textContent = $('#brush-size').value;
  $('#undo').title = t('paint.undo') + '\n⌘Z / Ctrl+Z';
  $('#redo').title = t('paint.redo') + '\n⇧⌘Z / Ctrl+Y';
  $('.tool-size').hidden = !inpaint && state.tool.markup !== 'pen' && state.tool.markup !== 'circle' && state.tool.markup !== 'arrow';
  $('#editor-caption').textContent = inpaint
    ? state.painted > 0 ? t('caption.inpaint', {p: Math.max(1, Math.round(state.painted * 100))}) : t('caption.inpaint_empty')
    : t('caption.markup');
}
function canvasPoint(event) { const box = paint.getBoundingClientRect(); return {x: (event.clientX - box.left) * paint.width / box.width, y: (event.clientY - box.top) * paint.height / box.height}; }
function brushWidth() { return Number($('#brush-size').value) * paint.width / Math.max(paint.getBoundingClientRect().width, 1); }
// Line width in canvas pixels, the same for Inpaint and Mark up: half the Size value in screen pixels (Size 20 = 10px).
function strokeWidth() { return Math.max(1, brushWidth() / 2); }
// Tools whose stroke width is the Size value: they get the brush outline instead of a crosshair.
function sizedTool() { const tool = state.tool[state.wf]; return state.wf === 'inpaint' ? tool === 'brush' || tool === 'eraser' : tool === 'pen'; }
var cursorTimer = 0; // var: render() can run before this line
function showBrushCursor(x, y) {
  const box = paint.getBoundingClientRect();
  if (!sizedTool() || !box.width) { $('#brush-cursor').hidden = true; return; }
  const d = strokeWidth() * box.width / paint.width;
  Object.assign($('#brush-cursor').style, {width: d + 'px', height: d + 'px', left: x + 'px', top: y + 'px'});
  $('#brush-cursor').classList.toggle('eraser', state.tool[state.wf] === 'eraser');
  $('#brush-cursor').hidden = false;
}
function syncCursorMode() { $('#surface').dataset.cursor = sizedTool() ? 'sized' : ''; if (!sizedTool()) $('#brush-cursor').hidden = true; }
function drawArrow(from, to) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x), head = Math.max(14, ctx.lineWidth * 3.5);
  ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - head * Math.cos(angle - 0.45), to.y - head * Math.sin(angle - 0.45));
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - head * Math.cos(angle + 0.45), to.y - head * Math.sin(angle + 0.45));
  ctx.stroke();
}
paint.addEventListener('pointerdown', event => {
  event.preventDefault(); paint.setPointerCapture(event.pointerId);
  const tool = state.tool[state.wf], inpaint = state.wf === 'inpaint';
  pushUndo();
  drawing = {tool, start: canvasPoint(event), snapshot: state.undo[state.undo.length - 1].data};
  ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = inpaint ? 'rgb(255,85,100)' : state.color;
  ctx.lineWidth = strokeWidth();
  ctx.lineCap = ctx.lineJoin = 'round';
  if (tool === 'brush' || tool === 'eraser' || tool === 'pen') {
    ctx.beginPath(); ctx.arc(drawing.start.x, drawing.start.y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(drawing.start.x, drawing.start.y);
  }
});
paint.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch') { const box = paint.getBoundingClientRect(); clearTimeout(cursorTimer); showBrushCursor(event.clientX - box.left, event.clientY - box.top); }
  if (!drawing) return;
  drawing.moved = true;
  const p = canvasPoint(event), {tool, start} = drawing;
  if (tool === 'circle' || tool === 'arrow') {
    ctx.putImageData(drawing.snapshot, 0, 0);
    if (tool === 'arrow') { drawArrow(start, p); return; }
    ctx.beginPath(); ctx.ellipse((p.x + start.x) / 2, (p.y + start.y) / 2, Math.abs(p.x - start.x) / 2, Math.abs(p.y - start.y) / 2, 0, 0, Math.PI * 2);
    state.wf === 'inpaint' ? ctx.fill() : ctx.stroke();
  } else { ctx.lineTo(p.x, p.y); ctx.stroke(); }
});
const endStroke = () => {
  if (!drawing) return;
  if (state.wf === 'markup' && (drawing.moved || drawing.tool === 'pen')) { const mark = `${MARK_WORDS[state.color]} ${MARK_WORDS[drawing.tool]}`; if (!state.markLog.includes(mark)) state.markLog.push(mark); }
  drawing = null; ctx.globalCompositeOperation = 'source-over'; measurePaint(); render(); };
paint.addEventListener('pointerup', endStroke);
paint.addEventListener('pointercancel', endStroke);
paint.addEventListener('pointerleave', () => { $('#brush-cursor').hidden = true; });
function measurePaint() {
  if (!paint.width) return;
  const data = ctx.getImageData(0, 0, paint.width, paint.height).data;
  let hit = 0, total = 0;
  for (let i = 3; i < data.length; i += 64) { total++; if (data[i] > 16) hit++; }
  const share = total ? hit / total : 0;
  if (state.wf === 'inpaint') state.painted = share; else state.marks = share > 0 ? 1 : 0;
}
function clearPaint() { ctx.clearRect(0, 0, paint.width, paint.height); state.painted = 0; state.marks = 0; state.markLog = []; }
function snapshotPaint() { return {data: ctx.getImageData(0, 0, paint.width, paint.height), marks: [...state.markLog]}; }
function pushUndo() { state.undo.push(snapshotPaint()); if (state.undo.length > 10) state.undo.shift(); state.redo = []; }
// Undo and Redo move one snapshot between the two stacks, keeping the current layer on the other side.
function stepHistory(from, to) {
  const snapshot = from.pop(); if (!snapshot) return;
  to.push(snapshotPaint());
  ctx.putImageData(snapshot.data, 0, 0); state.markLog = snapshot.marks; measurePaint(); render();
}
$('#editor-image').addEventListener('load', () => { if (state.wf === 'markup') drawMarkThumb(); });
$('#undo').onclick = () => stepHistory(state.undo, state.redo);
$('#redo').onclick = () => stepHistory(state.redo, state.undo);
$('#clear-paint').onclick = () => { pushUndo(); clearPaint(); render(); };
$('#brush-size').oninput = () => {
  state.size[state.wf] = Number($('#brush-size').value);
  $('#brush-size-value').textContent = $('#brush-size').value;
  // Preview the new size in the middle of the image while the slider moves.
  const box = paint.getBoundingClientRect();
  showBrushCursor(box.width / 2, box.height / 2);
  clearTimeout(cursorTimer); cursorTimer = setTimeout(() => { $('#brush-cursor').hidden = true; }, 900);
};
$('#preserve').onchange = () => render();
$('#mask-upload').onclick = () => $('#mask-input').click();
$('#mask-input').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    if (image.naturalWidth !== paint.width || image.naturalHeight !== paint.height) throw new Error(t('err.mask_size', {w: paint.width, h: paint.height, iw: image.naturalWidth, ih: image.naturalHeight}));
    pushUndo();
    ctx.clearRect(0, 0, paint.width, paint.height); ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, paint.width, paint.height);
    for (let i = 0; i < pixels.data.length; i += 4) { const v = pixels.data[i]; pixels.data[i] = 255; pixels.data[i + 1] = 85; pixels.data[i + 2] = 100; pixels.data[i + 3] = v; }
    ctx.putImageData(pixels, 0, 0); measurePaint(); maskError(); render();
  } catch (error) { maskError(error.message); } finally { URL.revokeObjectURL(url); }
};
function maskData() {
  const pixels = ctx.getImageData(0, 0, paint.width, paint.height);
  for (let i = 0; i < pixels.data.length; i += 4) { const v = pixels.data[i + 3]; pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v; pixels.data[i + 3] = 255; }
  const canvas = document.createElement('canvas'); canvas.width = paint.width; canvas.height = paint.height;
  canvas.getContext('2d').putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}

/* ---------------- Upscale shrink ---------------- */
async function shrinkSource() {
  const ref = state.refs[0]; if (!ref || !overLimit()) return;
  const [w, h] = shrinkTarget(ref), image = await loadImage(ref.data), canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high'; context.drawImage(image, 0, 0, w, h);
  state.refs[0] = {name: ref.name, data: canvas.toDataURL('image/png'), thumb: ref.thumb, width: w, height: h};
  referencesChanged();
  toast(t('toast.shrunk', {w, h}));
}

/* ---------------- Generate ---------------- */
function readSeed() {
  const text = $('#seed').value.trim();
  if (!text) return null;
  if (!/^\d+$/.test(text)) throw new Error(t('err.seed'));
  const seed = Number(text);
  if (!Number.isSafeInteger(seed)) throw new Error(t('err.seed_big'));
  return seed;
}
function focusMissing(missing) {
  const step = missing[0]?.step;
  if (document.body.dataset.pane === 'canvas') setPane('controls');
  const target = {prompt: '#prompt', subject: '#subject', source: state.refs.length ? '#shrink' : '#dropzone', paint: '#paint', size: '#custom-width'}[step];
  const node = target && $(target);
  if (node && !node.closest('[hidden]')) { node.scrollIntoView?.({block: 'center', behavior: 'smooth'}); if (node.focus) node.focus({preventScroll: true}); }
}
async function generate(enhance = false, options = {}) {
  if (state.page !== 'create') return;
  const {mode, missing} = updateCTA();
  if (mode === 'needed') { state.ctaTried = true; renderSettings(); focusMissing(missing); return; }
  if (mode !== 'ready') return;
  await referenceIngestion;
  formError();
  const wf = WF[state.wf];
  if (wf.mode === 'upscale') return upscale();
  try {
    const seed = readSeed(), [width, height] = dimensions(options.resolution ?? state.resolution);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16) throw new Error(t('err.dims'));
    const autoEnhance = $('#auto-enhance').checked && ['t2i', 'trans', 'edit'].includes(state.wf);
    if ((enhance || autoEnhance) && !state.enhancementReady) throw new Error(t('err.enhance_off'));
    let images = wf.images === 0 ? [] : state.refs.slice(0, refLimit()).map(r => r.data);
    if (state.wf === 'markup' && images.length && state.marks) {
      const canvas = document.createElement('canvas'); canvas.width = paint.width; canvas.height = paint.height;
      const context = canvas.getContext('2d'); context.drawImage(await loadImage(images[0]), 0, 0); context.drawImage(paint, 0, 0);
      images[0] = canvas.toDataURL('image/png');
    }
    const prompt = state.wf === 'rmbg' ? $('#subject').value.trim() : promptText();
    const c = controls();
    const payload = {prompt, mode: state.wf === 't2i' && images.length ? 'edit' : wf.mode, images_b64: images, width, height, seed,
      num_inference_steps: Number($('#steps').value), n: wf.mode === 'upscale' ? 1 : Number($('#count').value),
      negative_prompt: c.negative_prompt === false ? '' : $('#negative').value.trim(), true_cfg_scale: Number($('#guidance').value)};
    if (state.enhancementReady) { payload.enhance_prompt = !enhance && autoEnhance; payload.auto_aspect_ratio = payload.enhance_prompt && $('#auto-ratio').checked && !customSize(); }
    if (c.kv_cache && images.length) payload.use_kv_cache = $('#kv-cache').checked;
    if (c.reference_resolution && images.length) payload.reference_resolution = Number($('#reference-detail').value);
    if (state.dwmEnabled) payload.dwm_scale = Number($('#dwm-scale').value);
    if (qualityUsable()) payload.quality = Number($('#quality').value);
    if (state.wf === 'inpaint') { payload.mask_b64 = maskData(); payload.preserve_unmasked = $('#preserve').checked; }
    state.submittedVersion = state.inputVersion;
    state.lastError = null;
    const job = await postJSON(enhance ? '/api/images/enhance' : '/api/images/jobs', payload);
    startJob(job.id, enhance ? 'enhance' : 'image', {
      wf: state.wf, prompt, images: payload.n, steps: payload.num_inference_steps, quality: payload.quality,
      resolution: options.resolution ?? state.resolution, sized: STEPS[state.wf].includes('size') && !sizeFollowsReference() && !customSize(),
      source: state.wf === 'rmbg' ? state.refs[0]?.data : null});
  } catch (error) { formError(error.message); render(); }
}
async function upscale() {
  const ref = state.refs[0];
  try {
    const source = ref.galleryName ? {name: ref.galleryName} : {image_b64: ref.data};
    state.lastError = null;
    const scale = upscaleScale();
    const job = await postJSON('/api/images/upscale', {...source, scale});
    startJob(job.id, 'upscale', {wf: 'upscale', prompt: ref.name, images: 1, scale});
  } catch (error) { formError(error.message); render(); }
}
function startJob(id, kind, meta) {
  state.job = id; state.jobKind = kind; state.jobMeta = {...meta, started: Date.now() / 1000};
  try { localStorage.setItem('frosty.imageJob', JSON.stringify({id, kind, meta: {...meta, source: null}})); } catch {}
  if (kind !== 'enhance') state.results = state.results.filter(r => r.wf !== meta.wf);
  if (document.body.dataset.pane === 'controls' && kind !== 'enhance') setPane('canvas');
  $('#progress-fill').style.width = '0%';
  render();
  watchJob();
}
function jobProgress(job) {
  const stage = String(job.stage || '');
  const stageImage = stage.match(/image\s+(\d+)\s+of\s+(\d+)/i), stageStep = stage.match(/(?:sampling|step)\s+(\d+)\s*(?:\/|of)\s*(\d+)/i);
  const num = value => Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null;
  const image = num(job.sampling_image) || (stageImage ? Number(stageImage[1]) : null);
  const images = num(job.sampling_images) || (stageImage ? Number(stageImage[2]) : null);
  const step = num(job.sampling_step) ?? (stageStep ? Number(stageStep[1]) : null);
  const steps = num(job.sampling_steps) || (stageStep ? Number(stageStep[2]) : null);
  const total = num(job.total_steps) || (image && images && steps ? images * steps : null);
  const completed = num(job.completed_steps) ?? (image && steps && step != null ? (image - 1) * steps + step : null);
  return {stage, image, images, step, steps, total, completed};
}
function stageText(stage) {
  const s = stage.toLowerCase();
  if (/cancel/.test(s)) return t('stage.cancel');
  if (/queue|wait/.test(s)) return t('stage.queue');
  if (/making room|free/.test(s)) return t('stage.free');
  if (/load/.test(s)) return t('stage.load');
  if (/enhanc|rewrit/.test(s)) return t('stage.enhance');
  if (/decod/.test(s)) return t('stage.decode');
  if (/sav|output|publish/.test(s)) return t('stage.save');
  if (/encod|prepar|upload|start|prompt/.test(s)) return t('stage.prepare');
  return t('stage.work');
}
function showProgress(job) {
  const p = jobProgress(job), meta = state.jobMeta || {}, panel = $('#status-panel');
  const total = p.images || meta.images || 1;
  meta.image = p.image || meta.image || 1; meta.images = total;
  $('#job-title').textContent = state.jobKind === 'upscale' ? t('progress.upscale', {s: state.jobMeta?.scale || upscaleScale()})
    : state.jobKind === 'enhance' ? t('stage.enhance') : total > 1 ? t('progress.title', {n: meta.image, total}) : t('progress.title_one');
  const determinate = p.total > 0 && p.completed != null && (job.progress_determinate !== false);
  panel.dataset.state = job.status === 'done' ? 'done' : 'active';
  if (determinate) {
    const ratio = Math.min(1, Math.max(0, p.completed / p.total));
    meta.percent = Math.round(ratio * 100);
    $('#progress-fill').style.width = ratio * 100 + '%';
    $('#progress-percent').textContent = meta.percent + '%';
    $('#progress').max = p.total; $('#progress').value = p.completed;
    if (p.steps && p.step != null && state.jobKind !== 'upscale') {
      const r = p.step / p.steps;
      $('#progress-detail').textContent = t('progress.step', {s: p.step, t: p.steps, phase: t(r < 0.34 ? 'phase.early' : r < 0.6 ? 'phase.mid' : 'phase.late')});
    } else $('#progress-detail').textContent = stageText(p.stage);
  } else {
    meta.percent = null;
    $('#progress-percent').textContent = '';
    $('#progress').removeAttribute('value');
    $('#progress-detail').textContent = stageText(p.stage);
  }
  $('#progress-detail').title = p.stage;
  const elapsed = Math.max(0, Math.floor(Date.now() / 1000 - (job.created_at || meta.started)));
  $('#elapsed').textContent = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
}
let watchTimer = null;
async function watchJob() {
  clearTimeout(watchTimer);
  if (!state.job) return;
  try {
    const job = await api('/api/images/jobs/' + state.job);
    showProgress(job);
    if (['done', 'error', 'cancelled'].includes(job.status)) return finishJob(job);
    updateCTA();
    watchTimer = setTimeout(watchJob, 1500);
  } catch (error) {
    if (/unknown image job/i.test(error.message)) { clearJob(); formError(t('err.unknown_job')); render(); }
    else watchTimer = setTimeout(watchJob, 5000);
  }
}
function clearJob() { state.job = null; try { localStorage.removeItem('frosty.imageJob'); } catch {} }
function finishJob(job) {
  const meta = state.jobMeta || {}, kind = state.jobKind;
  clearJob();
  if (job.status === 'error') {
    const message = String(job.error || 'Render failed');
    state.lastError = {wf: meta.wf || state.wf, message, oom: /out of memory|\boom\b|mps backend|allocat/i.test(message), resolution: meta.resolution, sized: !!meta.sized};
  }
  if (job.status === 'cancelled') toast(t('toast.cancelled'));
  if (job.outputs?.length) {
    state.results = state.results.filter(r => r.wf !== meta.wf);
    state.results.push({id: job.id || String(Date.now()), wf: meta.wf, outputs: job.outputs, prompt: meta.prompt, steps: meta.steps, quality: meta.quality, source: meta.source, seconds: job.seconds});
    toast(job.outputs.length === 1 ? t('toast.saved', {n: 1}) : t('toast.saved_many', {n: job.outputs.length}), {label: t('toast.open_gallery'), action: () => route('gallery')});
  }
  if (job.status === 'done' && job.enhancement) showEnhancement(job.enhancement, kind === 'image');
  render();
  loadGallery();
}
$('#cancel').onclick = async () => {
  if (!state.job) return;
  $('#progress-detail').textContent = t('stage.cancel');
  try { await postJSON('/api/images/jobs/' + state.job + '/cancel', {}); } catch (error) { formError(error.message); }
};
$('#retry').onclick = () => { state.lastError = null; generate(); };
$('#retry-smaller').onclick = () => { state.resolution = Number($('#retry-smaller').dataset.res); state.lastError = null; render(); generate(); };

/* ---------------- Prompt enhancement ---------------- */
function invalidateEnhancement() { state.inputVersion++; $('#enhance-preview').hidden = true; state.enhancement = null; }
function showEnhancement(result, used = false) {
  state.enhancement = result;
  $('#use-enhanced').disabled = state.submittedVersion !== state.inputVersion;
  $('#enhanced-prompt').value = result.prompt;
  $('#enhance-preview').hidden = false;
  $('#enhance-preview .field-label').textContent = used ? t('enhance.used') : t('enhance.preview');
  let ratio = result.wh_ratio;
  if (!RATIOS[ratio] && result.ratio_follow) {
    const match = result.ratio_follow.match(/^<image(\d+)>$/), ref = match && state.refs[Number(match[1]) - 1];
    if (ref) ratio = Object.keys(RATIOS).reduce((best, key) => Math.abs(RATIOS[key][0] / RATIOS[key][1] - ref.width / ref.height) < Math.abs(RATIOS[best][0] / RATIOS[best][1] - ref.width / ref.height) ? key : best, '1:1');
  }
  state.enhancement.suggestedRatio = RATIOS[ratio] ? ratio : null;
  $('#enhance-ratio-row').hidden = !state.enhancement.suggestedRatio;
  $('#enhance-ratio').checked = false;
  $('#enhance-ratio-label').textContent = t('enhance.ratio', {r: ratio || ''});
  if (document.body.dataset.pane === 'canvas') setPane('controls');
}
$('#enhance').onclick = () => generate(true);
$('#use-enhanced').onclick = () => {
  const value = $('#enhanced-prompt').value.trim(); if (!value) return;
  $('#prompt').value = value; $('#auto-enhance').checked = false; $('#auto-ratio').checked = false;
  if ($('#enhance-ratio').checked && state.enhancement?.suggestedRatio) state.ratio = state.enhancement.suggestedRatio;
  $('#enhance-preview').hidden = true; formError(); render();
};
$('#discard-enhanced').onclick = () => { $('#enhance-preview').hidden = true; state.enhancement = null; };

/* ---------------- Health & memory ---------------- */
function applyHealth(h) {
  // An offline engine reports no capabilities; keep what we last knew so the form and the user's input stay put.
  const knows = Array.isArray(h.capabilities) ? h.capabilities.length > 0 : true;
  if (!knows && state.health) { state.health = {...state.health, error: h.error}; return; }
  state.health = h;
  state.capabilities = knows ? new Set(h.capabilities || ['text_to_image', 'image_edit', 'multi_reference', 'transparent_png', 'transparent_edit', 'subject_extraction', 'mask_edit', 'annotation_edit']) : null;
  $('#g-reveal').hidden = !state.capabilities?.has('reveal_folder');
  state.controls = knows ? h.controls || {} : {};
  if (!knows) return;
  const c = state.controls;
  if (!state.controlsInitialized) {
    const list = resolutions(), preferred = Number(c.resolution_default);
    state.resolution = list.includes(preferred) ? preferred : list.includes(state.resolution) ? state.resolution : list[0];
    const steps = c.steps;
    if (steps && typeof steps === 'object') {
      if (Number.isFinite(Number(steps.min))) $('#steps').min = String(steps.min);
      if (steps.max != null && Number.isFinite(Number(steps.max))) $('#steps').max = String(steps.max); else $('#steps').removeAttribute('max');
      if (Number(steps.step) > 0) $('#steps').step = String(steps.step);
      if (Number.isFinite(Number(steps.default))) $('#steps').value = String(steps.default);
    }
    const guidance = c.guidance;
    if (guidance && typeof guidance === 'object') {
      for (const key of ['min', 'max', 'step']) if (guidance[key] != null && Number.isFinite(Number(guidance[key]))) $('#guidance')[key] = String(guidance[key]); else $('#guidance').removeAttribute(key);
      if (Number.isFinite(Number(guidance.default))) $('#guidance').value = String(guidance.default);
    }
    if (c.negative_prompt === false) $('#negative').value = '';
    const quality = c.quality;
    if (quality && typeof quality === 'object') {
      for (const key of ['min', 'max', 'step']) if (Number.isFinite(Number(quality[key]))) $('#quality')[key] = String(quality[key]);
      if (Number.isFinite(Number(quality.default))) $('#quality').value = String(quality.default);
    }
    state.controlsInitialized = true;
  }
  const dwmEnabled = !!h.dwm?.enabled, select = $('#dwm-scale');
  state.dwmEnabled = dwmEnabled;
  if (!state.dwmInitialized && !state.dwmTouched && h.dwm_default_scale != null) {
    const value = String(h.dwm_default_scale);
    if (![...select.options].some(o => o.value === value)) select.add(new Option(value, value));
    select.value = value; state.dwmInitialized = true;
  }
  state.enhancementReady = !!h.prompt_enhancement?.t2i && !!h.prompt_enhancement?.edit;
  if (!state.enhancementReady) { $('#auto-enhance').checked = false; $('#auto-ratio').checked = false; }
  if (!workflowAvailable(WF[state.wf])) state.wf = 't2i';
}
async function refreshHealth() {
  clearTimeout(refreshHealth.timer);
  state.checking = true;
  try {
    const h = await api('/api/images/health');
    state.reachable = true; state.ready = !!h.ready; state.loading = !!h.loading; state.healthError = h.error || '';
    applyHealth(h);
  } catch (error) {
    state.reachable = false; state.ready = false; state.loading = false; state.healthError = error.message;
  }
  state.checking = false;
  const delay = engineOffline() ? 8000 : 12000;
  state.nextHealthAt = Date.now() + delay;
  refreshHealth.timer = setTimeout(refreshHealth, delay);
  render();
}
// While offline, keep the countdown honest once a second (text only, no animation).
setInterval(() => { if (engineOffline() && !document.hidden) { renderCanvas(); updateCTA(); } }, 1000);
async function refreshMemory() {
  if (!document.hidden) {
    try {
      const response = await fetch('/api/system/memory', {cache: 'no-store'});
      const data = response.ok ? await response.json() : null;
      state.memory = data && data.total_bytes > 0 ? data : null;
    } catch { state.memory = null; }
    renderTopbar();
    if (state.page === 'create' && STEPS[state.wf].includes('size')) renderSettings();
  }
  setTimeout(refreshMemory, 5000);
}
$('#reconnect').onclick = () => { $('#offline-retry').textContent = t('offline.checking'); refreshHealth(); };

/* ---------------- Workflow intro ---------------- */
// 'off' = don't show again, 'on' = keep showing. Before v2 an unticked box saved 'on' on every
// close, so only an old 'off' is carried over; old 'on' values are ignored.
function introPref(id) {
  try { return localStorage.getItem('frosty.intro.v2.' + id) ?? (localStorage.getItem('frosty.intro.' + id) === 'off' ? 'off' : null); } catch { return null; }
}
function introDismissed(id) { return introPref(id) === 'off'; }
// 'on' = the user unticked "Don't show again": show it every time they pick the workflow.
// No choice yet: show it once per page session.
function maybeShowIntro() {
  const pref = introPref(state.wf);
  if (pref === 'on' || (pref !== 'off' && !state.introSeen.has(state.wf))) openIntro();
}
/* ---------------- Intro demos: each input, then the result ---------------- */
// Real Qwen Image / SeedVR2 outputs from the example prompts in each intro (ui/intro/*.webp).
const DEMO_IMG = name => `/intro/${name}.webp`;
// in: inputs as [caption key, image | {prompt} | {quote}, 'small'?]; out: [image, transparent?]
const DEMOS = {
  t2i: {in: [['step.prompt', {prompt: 'demo.t2i'}]], out: ['panda']},
  trans: {in: [['step.prompt', {prompt: 'demo.trans'}]], out: ['trans', true]},
  edit: {in: [['demo.image1', 'panda'], ['demo.image2', 'mug'], ['step.prompt', {quote: 2}]], out: ['edit']},
  inpaint: {in: [['demo.original', 'panda'], ['demo.mask', 'mask'], ['step.prompt', {quote: 2}]], out: ['inpaint']},
  markup: {in: [['demo.marked', 'marked'], ['step.prompt', {quote: 2}]], out: ['markup']},
  rmbg: {in: [['demo.original', 'panda'], ['step.subject', {quote: 1}]], out: ['rmbg', true]},
  upscale: {in: [['demo.original', 'panda', 'small']], out: ['x4']},
};
const unquote = text => text.trim().replace(/^[“「"']+|[”」"']+$/g, '').trim();
// Words for spaced scripts; characters (letters/digits only) for CJK.
function promptLength(text) {
  if (/[\u3400-\u9fff]/.test(text)) return t('demo.chars', {n: (text.match(/[\p{L}\p{N}]/gu) || []).length});
  const n = text.split(/\s+/).filter(Boolean).length;
  return t(n === 1 ? 'demo.word' : 'demo.words', {n});
}
function demoPrompt(text) {
  return el('div', {class: 'demo-box demo-prompt'},
    el('i', {class: 'demo-quote-mark', 'aria-hidden': 'true', text: '\u201C'}),
    el('p', {class: 'demo-quote', text}),
    el('div', {class: 'demo-prompt-foot', 'aria-hidden': 'true'}, el('span', {text: promptLength(text)}), el('i', {class: 'demo-send'}, icon('arrow-up'))));
}
function demoImage(name, {transparent = false, small = false} = {}) {
  return el('div', {class: 'demo-box' + (transparent ? ' checker' : '') + (small ? ' small' : '')},
    el('img', {src: DEMO_IMG(name), alt: '', loading: 'lazy', decoding: 'async', width: 320, height: 320}));
}
function demoPanel(caption, box) { return el('figure', {class: 'demo'}, box, el('figcaption', {text: caption})); }
function renderDemo(id, data, fill) {
  const demo = DEMOS[id], parts = [];
  demo.in.forEach(([key, what, size], i) => {
    if (i) parts.push(el('span', {class: 'demo-op', 'aria-hidden': 'true', text: '+'}));
    const box = typeof what === 'string' ? demoImage(what, {small: size === 'small'})
      : demoPrompt(unquote(fill(what.prompt ? t(what.prompt) : data.steps[what.quote][1])));
    parts.push(demoPanel(t(key), box));
  });
  parts.push(el('span', {class: 'demo-op', 'aria-hidden': 'true'}, icon('arrow-right')));
  const resultCaption = id === 'upscale' ? t('demo.result_scale', {s: upscaleChoices()}) : t('demo.result');
  parts.push(demoPanel(resultCaption, demoImage(demo.out[0], {transparent: !!demo.out[1]})));
  $('#intro-demo').replaceChildren(...parts);
  $('#intro-demo').style.setProperty('--n', String(demo.in.length + 1));
}
function renderIntro() {
  const id = state.wf, data = t('intro.' + id), vars = {max: maxRefs(), extra: Math.max(0, refLimit('inpaint') - 1), mp: limitMp(), s: upscaleScale(), choices: upscaleChoices(), limits: upscaleLimits()};
  const fill = text => text.replace(/\{(\w+)\}/g, (m, k) => vars[k] != null ? vars[k] : m);
  $('#intro-title').textContent = t(`wf.${id}.title`);
  $('#intro-lede').textContent = fill(data.lede);
  renderDemo(id, data, fill);
  // No text step list: the demo above already shows the steps (user decision). data.steps still feeds the demo prompts.
  $('#intro-needs').replaceChildren(...data.needs.map(item => el('li', {}, icon('check'), el('span', {text: fill(item)}))));
  const c = controls(), model = [];
  if (id === 'upscale') {
    $('#intro-model-title').textContent = c.upscale?.label || 'SeedVR2';
    if (maxPixels()) model.push(t('model.up_limit', {limits: upscaleLimits()}));
    model.push(t('model.up_scale', {choices: upscaleChoices()}), t('model.up_none'));
  } else {
    $('#intro-model-title').textContent = modelLabel() || 'Qwen Image';
    model.push(t('model.sizes', {list: resolutions().map(r => SIZE_LABEL[r] || r).join(' / ')}));
    if (c.steps) model.push(t('model.steps', {d: c.steps.default, m: c.steps.min}));
    if (!['inpaint', 'markup', 'rmbg'].includes(id)) model.push(t('model.images', {n: maxImagesPerRun()}));
    if (c.guidance && c.guidance.min != null && c.guidance.min === c.guidance.max) model.push(t('model.guidance', {v: c.guidance.min}));
    if (c.negative_prompt === false) model.push(t('model.no_negative'));
  }
  // "Sizes: 384 / 512" becomes a label/value row; plain facts stay one line.
  $('#intro-model').replaceChildren(...model.map(item => {
    const kv = item.match(/^([^:：]{1,20})[:：]\s*(.+)$/);
    return kv ? el('li', {class: 'kv'}, el('span', {text: kv[1]}), el('b', {text: kv[2]})) : el('li', {text: item});
  }));
  $('#intro-start').textContent = data.start;
  // Checked by default: each intro shows once on its own; unticking it keeps it coming back.
  $('#intro-dont-show').checked = introPref(id) !== 'on';
}
let lastFocus = null;
function openIntro() {
  state.introSeen.add(state.wf);
  renderIntro();
  lastFocus = document.activeElement;
  openScrim($('#intro'));
  $('#intro-start').focus();
}
function closeIntro() {
  try { localStorage.setItem('frosty.intro.v2.' + state.wf, $('#intro-dont-show').checked ? 'off' : 'on'); } catch {}
  closeScrim($('#intro'), () => {
    // Show where the intro lives now, once.
    const info = $('#intro-open'); info.classList.add('callout'); setTimeout(() => info.classList.remove('callout'), 2400);
    if (lastFocus?.focus) lastFocus.focus({preventScroll: true});
  });
}
// Every dialog opens scrolled to the top, wherever it was left last time.
function openScrim(scrim) { scrim.hidden = false; for (const modal of scrim.querySelectorAll('.modal')) modal.scrollTop = 0; requestAnimationFrame(() => requestAnimationFrame(() => scrim.classList.add('open'))); }
function closeScrim(scrim, after) {
  scrim.classList.remove('open');
  const done = () => { scrim.hidden = true; after?.(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 180);
}
$('#intro-open').onclick = openIntro;
$('#intro-open-mobile').onclick = openIntro;
$('#intro-close').onclick = closeIntro;
$('#intro-start').onclick = closeIntro;
$('#intro').addEventListener('click', event => { if (event.target === $('#intro')) closeIntro(); });

/* ---------------- Confirm (in-app, replaces window.confirm) ---------------- */
let confirmResolve = null;
function confirmDialog({title, body, ok}) {
  if (confirmResolve) confirmResolve(false);
  $('#confirm-title').textContent = title;
  $('#confirm-body').textContent = body;
  $('#confirm-ok').textContent = ok;
  const previous = document.activeElement;
  openScrim($('#confirm'));
  $('#confirm-cancel').focus();  // Destructive: the safe choice gets the default focus.
  return new Promise(resolve => {
    confirmResolve = answer => { confirmResolve = null; closeScrim($('#confirm'), () => previous?.focus?.()); resolve(answer); };
  });
}
function answerConfirm(answer) { confirmResolve?.(answer); }
$('#confirm-ok').onclick = () => answerConfirm(true);
$('#confirm-cancel').onclick = () => answerConfirm(false);
$('#confirm').addEventListener('click', event => { if (event.target === $('#confirm')) answerConfirm(false); });
$('#confirm').addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;  // Keep focus inside the two buttons.
  const buttons = [$('#confirm-cancel'), $('#confirm-ok')], index = buttons.indexOf(document.activeElement);
  event.preventDefault(); buttons[(index + 1) % 2].focus();
});

/* ---------------- Preview ---------------- */
function previewRef(ref, index) { openPreview(ref.data, t('preview.caption', {n: index + 1, name: ref.name, w: ref.width, h: ref.height})); }
// Full-size view of any image: a reference, a result or a gallery item.
function openPreview(src, caption) {
  $('#preview-image').src = src;
  $('#preview-caption').textContent = caption;
  openScrim($('#preview'));
  $('#preview-close').focus();
}
const closePreview = () => closeScrim($('#preview'), () => { $('#preview-image').removeAttribute('src'); });
$('#preview-close').onclick = closePreview;
// Any click outside the close button's own handler closes the lightbox, the image included.
$('#preview').addEventListener('click', event => { if (!event.target.closest('#preview-close')) closePreview(); });

/* ---------------- Toast ---------------- */
let toastTimer = null;
$('#g-reveal').onclick = () => postJSON('/api/images/gallery/reveal', {}).catch(error => toast(error.message));
function toast(message, action = null) {
  const node = $('#toast');
  $('#toast-message').textContent = message;
  $('#toast-action').hidden = !action;
  if (action) { $('#toast-action').textContent = action.label; $('#toast-action').onclick = () => { hideToast(); action.action(); }; }
  node.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('open')));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 7000 : 4000);
}
function hideToast() { const node = $('#toast'); node.classList.remove('open'); clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, 180); }
$('#toast-close').onclick = hideToast;

/* ---------------- File choosing, drop, paste ---------------- */
function chooseFiles(target = 'source') { state.fileTarget = target; $('#file-input').click(); }
$('#file-input').onchange = async event => { const files = [...event.target.files]; event.target.value = ''; await addFiles(files, state.fileTarget === 'replace-all' ? 'replace-all' : state.fileTarget); state.fileTarget = 'source'; };
$('#dropzone').onclick = event => toggleReplaceMenu(event.currentTarget, 'source');
$('#canvas-drop-open').onclick = event => toggleReplaceMenu(event.currentTarget, 'source');
$('#add-images').onclick = event => { if (event.currentTarget.getAttribute('aria-disabled') !== 'true') toggleReplaceMenu(event.currentTarget, 'source'); };
$('#add-extra').onclick = event => toggleReplaceMenu(event.currentTarget, 'extra');
$('#shrink').onclick = shrinkSource;
$('#use-1k').onclick = () => { state.resolution = 1024; render(); };
// target: where the pick goes ('source' adds; a slot index replaces that image).
function pickFromGallery(target = 'source') { gallery.pickTarget = target; gallery.picking = true; gallery.selecting = true; route('gallery'); }
// Add or Replace: a small menu to pick from the Gallery or upload a file (target: 'source', 'extra' or a slot index).
var replaceMenuFor = null; // var: renderSlots() can run before this line
function closeReplaceMenu() {
  replaceMenuFor = null;
  const menu = $('#replace-menu'); if (!menu) return;
  menu.previousElementSibling?.setAttribute('aria-expanded', 'false'); menu.remove();
}
function toggleReplaceMenu(button, index) {
  const open = !!$('#replace-menu'); closeReplaceMenu(); if (!open) openReplaceMenu(button, index, true);
}
function openReplaceMenu(button, index, focus) {
  replaceMenuFor = index;
  const item = (ic, key, action) => el('button', {type: 'button', role: 'menuitem', onclick: () => { closeReplaceMenu(); action(); }}, icon(ic), el('span', {text: t(key)}));
  const menu = el('div', {class: 'replace-menu', id: 'replace-menu', role: 'menu'},
    item('image', 'source.from_gallery', () => pickFromGallery(index)), item('upload', 'source.upload', () => chooseFiles(index)));
  button.after(menu); button.setAttribute('aria-expanded', 'true');
  if (focus) menu.querySelector('button').focus();
}
document.addEventListener('click', event => { if (!event.target.closest('#replace-menu, [aria-haspopup="menu"]')) closeReplaceMenu(); });
for (const zone of [$('#dropzone'), $('#canvas-drop'), $('#canvas'), $('#add-extra')]) {
  zone.addEventListener('dragover', event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); zone.classList.add('drag'); } });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
  zone.addEventListener('drop', event => {
    zone.classList.remove('drag');
    const files = [...event.dataTransfer.files].filter(f => f.type.startsWith('image/'));
    if (!files.length || WF[state.wf].images === 0) return;
    event.preventDefault(); event.stopPropagation();
    addFiles(files, zone.id === 'add-extra' ? 'extra' : 'source');
  });
}
document.addEventListener('paste', event => {
  if (state.page !== 'create' || WF[state.wf].images === 0) return;
  const files = [...(event.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { event.preventDefault(); addFiles(files, 'source'); }
});

/* ---------------- Form wiring ---------------- */
$('#prompt').addEventListener('input', () => { invalidateEnhancement(); renderSettings(); });
$('#subject').addEventListener('input', () => renderSettings());
// Seed: digits only. Strip anything else as it is typed or pasted, keeping the caret in place.
$('#seed').addEventListener('input', event => {
  const field = event.target, clean = field.value.replace(/\D+/g, '').slice(0, 16);
  if (clean !== field.value) { const caret = Math.max(0, (field.selectionStart ?? clean.length) - (field.value.length - clean.length)); field.value = clean; field.setSelectionRange(caret, caret); }
});
$('#seed-random').onclick = () => {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  $('#seed').value = String(value); renderSettings();
};
for (const id of ['steps', 'count', 'seed', 'custom-width', 'custom-height', 'quality']) $('#' + id).addEventListener('input', () => renderSettings());
$('#quality-value').addEventListener('change', event => {
  const text = event.target.value.trim().toLowerCase();
  const value = !text || text === 'off' || text === t('adv.quality_off').toLowerCase() ? 0 : Number(text.replace(',', '.'));
  event.target.blur();
  if (Number.isFinite(value)) setQuality(value); else renderSettings();
});
$('#quality-value').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
for (const button of $$('[data-step-for]')) button.onclick = () => {
  const input = $('#' + button.dataset.stepFor), min = Number(input.min || 1), max = input.max ? Number(input.max) : Infinity;
  input.value = String(Math.min(max, Math.max(min, (Number(input.value) || min) + Number(button.dataset.delta))));
  renderSettings();
};
$('#custom-size').onchange = () => {
  // Start the custom fields from the preset the user was looking at.
  if (customSize()) {
    $('#auto-ratio').checked = false;
    const scale = state.resolution / 2048, [w, h] = RATIOS[state.ratio].map(value => Math.round(value * scale / 32) * 32);
    $('#custom-width').value = String(w); $('#custom-height').value = String(h);
  }
  render();
};
$('#auto-enhance').onchange = () => { if (!$('#auto-enhance').checked) $('#auto-ratio').checked = false; };
$('#auto-ratio').onchange = () => { if ($('#auto-ratio').checked) $('#auto-enhance').checked = true; };
$('#dwm-scale').onchange = () => { state.dwmTouched = true; };
$('#generate').onclick = () => generate();
$('#workflow-select').onchange = event => selectWorkflow(event.target.value, true);
$('#settings-scroll').addEventListener('scroll', updateScrollHint, {passive: true});
for (const button of $$('[data-details-for]')) button.onclick = () => {
  const target = $('#' + button.dataset.detailsFor); target.hidden = !target.hidden;
  button.textContent = t(target.hidden ? 'common.view_details' : 'common.hide_details');
};
function setPane(pane) {
  document.body.dataset.pane = pane;
  for (const tab of $$('[data-pane-tab]')) tab.setAttribute('aria-selected', String(tab.dataset.paneTab === pane));
}
for (const tab of $$('[data-pane-tab]')) tab.onclick = () => setPane(tab.dataset.paneTab);
/* Language menu: EN / 繁中 / 简中 */
function syncLangMenu() {
  document.documentElement.lang = lang;
  $('#lang-current').textContent = LANG_SHORT[lang];
  for (const item of $$('#lang-list [data-lang]')) item.setAttribute('aria-checked', String(item.dataset.lang === lang));
}
function openLangMenu(focusCurrent = true) {
  const menu = $('#lang-list');
  menu.hidden = false; $('#lang-trigger').setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => menu.classList.add('open'));
  if (focusCurrent) (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild).focus();
}
function closeLangMenu(refocus = false) {
  const menu = $('#lang-list');
  if (menu.hidden) return;
  menu.classList.remove('open'); $('#lang-trigger').setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!menu.classList.contains('open')) menu.hidden = true; }, 120);
  if (refocus) $('#lang-trigger').focus();
}
$('#lang-trigger').onclick = () => $('#lang-list').hidden ? openLangMenu() : closeLangMenu();
$('#lang-trigger').addEventListener('keydown', event => { if (event.key === 'ArrowDown') { event.preventDefault(); openLangMenu(); } });
$('#lang-list').addEventListener('keydown', event => {
  const items = $$('#lang-list [data-lang]'), index = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[(index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  else if (event.key === 'Escape') { event.stopPropagation(); closeLangMenu(true); }
  else if (event.key === 'Tab') closeLangMenu();
});
for (const item of $$('#lang-list [data-lang]')) item.onclick = () => { setLang(item.dataset.lang); closeLangMenu(true); };
document.addEventListener('pointerdown', event => { if (!$('#lang-menu').contains(event.target)) closeLangMenu(); });

document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') { event.preventDefault(); generate(); return; }
  // Cmd/Ctrl+Z undoes the last paint stroke; text fields keep their own undo.
  if ((event.metaKey || event.ctrlKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase()) && !$('#editor').hidden
    && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
    const redo = event.shiftKey || event.key.toLowerCase() === 'y';
    event.preventDefault(); $(redo ? '#redo' : '#undo').click(); return;
  }
  if (event.key === 'Escape') {
    if ($('#replace-menu')) return closeReplaceMenu();
    if (confirmResolve) return answerConfirm(false);
    if (!$('#intro').hidden) return closeIntro();
    if (!$('#preview').hidden) return closePreview();
    if (state.page === 'gallery' && gallery.detail) return closeDetails();
    if (!$('#toast').hidden) return hideToast();
  }
  if (state.page === 'gallery' && gallery.detail && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) {
    event.preventDefault();
    const items = shownItems(), index = items.findIndex(item => item.id === gallery.detail);
    const columns = Math.max(1, getComputedStyle($('#g-grid')).gridTemplateColumns.split(' ').length);
    const delta = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns}[event.key];
    const next = items[Math.min(items.length - 1, Math.max(0, index + delta))];
    if (next) { openDetails(next.id); document.querySelector(`[data-id="${next.id}"] .card-img`)?.focus(); }
  }
});

/* ---------------- Routing ---------------- */
function route(page, push = true) {
  state.page = page;
  document.body.dataset.page = page;
  $('#page-create').hidden = page !== 'create';
  $('#page-gallery').hidden = page !== 'gallery';
  const path = page === 'gallery' ? '/image/gallery' : '/image';
  if (push && location.pathname !== path) history.pushState({page}, '', path);
  document.title = (page === 'gallery' ? t('nav.gallery') : t('nav.create')) + ' · Frosty Studio';
  if (page === 'gallery') { loadGallery(); }
  else { $('#g-grid').replaceChildren(); gallery.picking = false; gallery.pickTarget = null; gallery.selecting = false; gallery.selected.clear(); gallery.detail = null; } // release decoded thumbnails
  render();
}
for (const link of $$('[data-route]')) link.addEventListener('click', event => { if (event.metaKey || event.ctrlKey) return; event.preventDefault(); route(link.dataset.route); });
window.addEventListener('popstate', () => route(location.pathname.startsWith('/image/gallery') ? 'gallery' : 'create', false));

/* ---------------- Gallery ---------------- */
const gallery = {items: [], trash: [], trashCount: 0, loaded: false, filter: 'all', trashView: false, search: '', sort: 'new', selected: new Set(), selecting: false, picking: false, pickTarget: null, detail: null, busy: false, request: 0, lastTrash: []};
async function loadGallery() {
  const version = ++gallery.request;
  try {
    const result = await api('/api/images/gallery');
    if (!result.ok) throw new Error(result.error || 'Gallery unavailable');
    const trash = state.page === 'gallery' && gallery.trashView ? await api('/api/images/gallery/trash') : null;
    if (version !== gallery.request) return;
    gallery.loaded = true;
    gallery.items = result.items || [];
    gallery.trashCount = result.trash_count || 0;
    if (trash) gallery.trash = trash.items || [];
    const countEl = $('#gallery-count');
    countEl.textContent = String(result.count ?? gallery.items.length);
    countEl.hidden = false;
    const trashCountEl = $('#trash-count');
    trashCountEl.textContent = String(gallery.trashCount);
    trashCountEl.hidden = false;
    const valid = new Set(shownItems().map(item => item.id));
    gallery.selected = new Set([...gallery.selected].filter(id => valid.has(id)));
    if (gallery.detail && !valid.has(gallery.detail)) gallery.detail = null;
    $('#gallery-error').textContent = '';
  } catch (error) { if (version === gallery.request) { gallery.loaded = true; $('#gallery-error').textContent = error.message; } }
  if (state.page === 'gallery') renderGallery();
}
function shownItems() {
  const query = gallery.search.trim().toLowerCase();
  let items = gallery.trashView ? gallery.trash : gallery.items.filter(item => gallery.filter === 'all' || wfOfItem(item) === gallery.filter);
  if (query) items = items.filter(item => String(item.prompt || item.name).toLowerCase().includes(query));
  const time = item => item.deleted_at || item.created_at || 0;
  return [...items].sort((a, b) => gallery.sort === 'old' ? time(a) - time(b) : time(b) - time(a));
}
function itemTitle(item) { const text = String(item.prompt || '').trim(); return text ? text.split(/[,.\n]/)[0].slice(0, 60) : item.name; }
function renderGallery() {
  if (state.page !== 'gallery') return;
  const counts = {all: gallery.items.length};
  for (const item of gallery.items) { const id = wfOfItem(item); counts[id] = (counts[id] || 0) + 1; }
  const loading = !gallery.loaded;
  $('#g-filters').replaceChildren(...[['all', t('g.all')], ...WORKFLOWS.filter(w => counts[w.id] || workflowAvailable(w)).map(w => [w.id, t(`wf.${w.id}.title`)])].map(([id, label]) =>
    el('button', {type: 'button', class: 'g-filter', 'aria-pressed': String(!gallery.trashView && gallery.filter === id), onclick: () => { gallery.trashView = false; gallery.filter = id; gallery.selected.clear(); gallery.detail = null; renderGallery(); }},
      el('span', {text: label, title: label}), el('span', {class: 'n', text: loading ? '' : String(counts[id] || 0)}))));
  $('#g-trash-tab').setAttribute('aria-pressed', String(gallery.trashView));
  const searchLabel = t(gallery.trashView ? 'g.search_trash' : 'g.search');
  $('#g-search').placeholder = searchLabel;
  $('#g-search-toggle').title = searchLabel;
  $('#g-search-toggle').setAttribute('aria-label', searchLabel);
  const items = shownItems();
  $('#g-title').textContent = gallery.trashView ? t('g.trash') : gallery.filter === 'all' ? t('g.title') : t(`wf.${gallery.filter}.title`);
  $('#g-sub').textContent = loading ? t('g.loading') : gallery.trashView
    ? t('g.sub_trash', {n: gallery.trash.length, size: formatBytes(gallery.trash.reduce((sum, item) => sum + (item.size || 0), 0))})
    : pickingOne() ? t('g.pick_one') : gallery.picking ? t('g.pick_refs') : t('g.sub', {n: items.length});
  // Trash uses the same Select (then Restore / Delete forever in the bar); Select all + Delete forever empties it.
  $('#g-head-actions').hidden = loading || (!items.length && !gallery.picking);
  $('#trash-note').hidden = true;
  $('#g-select-toggle').textContent = t(gallery.picking ? 'g.cancel' : gallery.selecting ? 'g.done' : 'g.select');
  // Select all / Deselect all: only while selecting, over the images shown (filter + search apply).
  const allShown = items.length > 0 && items.every(item => gallery.selected.has(item.id));
  $('#g-select-all').hidden = loading || !items.length || pickingOne() || !(gallery.selecting || gallery.selected.size > 0);
  $('#g-select-all').textContent = t(allShown ? 'g.deselect_all' : 'g.select_all');
  const grid = $('#g-grid');
  grid.setAttribute('aria-busy', String(loading));
  grid.classList.toggle('selecting', !pickingOne() && (gallery.selecting || gallery.selected.size > 0));
  grid.classList.toggle('pick-one', pickingOne());
  const skeletons = () => Array.from({length: 8}, () => el('div', {class: 'card card-skeleton', 'aria-hidden': 'true'},
    el('div', {class: 'skel-img'}), el('div', {class: 'card-body'}, el('div', {class: 'skel-line'}), el('div', {class: 'skel-line short'}))));
  const emptyState = () => {
    const filtered = !!gallery.search.trim() || (!gallery.trashView && gallery.filter !== 'all');
    const ic = filtered ? 'search' : gallery.trashView ? 'trash' : 'image';
    const msg = filtered ? t('g.empty_filter') : gallery.trashView ? t('g.trash_empty') : t('g.empty');
    return el('div', {class: 'g-empty'},
      el('span', {class: 'g-empty-ic', 'aria-hidden': 'true'}, icon(ic)),
      el('p', {text: msg}),
      filtered ? el('button', {type: 'button', class: 'btn btn-sm', text: t('g.clear'), onclick: () => {
        $('#g-search').value = ''; gallery.search = ''; syncSearchClear(); setMobileSearch(false);
        if (!gallery.trashView) gallery.filter = 'all';
        renderGallery();
      }}) : null);
  };
  grid.replaceChildren(...(loading ? skeletons() : items.length ? items.map(galleryCard) : [emptyState()]));
  renderSelectionBar();
  renderDetails();
}
function trashThumb(item) { return `/api/images/gallery/trash/${item.id}/thumb`; }
function galleryCard(item) {
  const selected = gallery.selected.has(item.id);
  const card = el('article', {class: 'card' + (gallery.detail === item.id ? ' active' : ''), role: 'listitem', 'data-id': item.id, 'aria-selected': String(selected)});
  const check = el('button', {type: 'button', class: 'card-check', role: 'checkbox', 'aria-checked': String(selected), 'aria-label': itemTitle(item), onclick: event => { event.stopPropagation(); toggleSelect(item.id); }}, icon('check'));
  const open = () => (gallery.selecting || gallery.selected.size) ? toggleSelect(item.id) : openDetails(item.id);
  if (gallery.trashView) {
    // Falls back to the trash icon if the file can no longer be read.
    const thumb = el('img', {src: trashThumb(item), alt: '', loading: 'lazy', decoding: 'async', onerror: event => event.target.replaceWith(icon('trash'))});
    // Same hover bar as gallery cards: Restore · Delete forever.
    const act = (ic, key, onclick, cls) => el('button', {type: 'button', class: cls, title: t(key), 'aria-label': t(key), disabled: gallery.busy, onclick: event => { event.stopPropagation(); onclick(); }}, icon(ic), el('span', {text: t(key)}));
    const hover = el('div', {class: 'card-hover'},
      act('restore', 'g.restore', () => restoreImages([item.id])),
      act('trash', 'g.delete', () => purgeImages([item.id]), 'danger'));
    card.append(check, el('div', {style: 'position:relative'},
      el('div', {class: 'card-trash card-img checker', tabindex: '0', role: 'button', 'aria-label': itemTitle(item), onclick: open, onkeydown: e => { if (e.key === 'Enter') open(); }}, thumb), hover),
      el('div', {class: 'card-body'}, el('b', {text: itemTitle(item), title: item.prompt || item.name}), el('span', {text: t('g.deleted_at', {when: formatDate(item.deleted_at)})})));
    return card;
  }
  if (pickingOne()) {
    // Only one image is needed: a click on the card uses it right away, no checkbox or confirm bar.
    const use = () => addPicked([item.name]);
    card.append(el('div', {style: 'position:relative'},
      el('button', {type: 'button', class: 'card-img checker', 'aria-label': t('g.use') + ': ' + itemTitle(item), onclick: use},
        el('img', {src: item.thumb_url || item.file_url, alt: '', loading: 'lazy', decoding: 'async'})),
      el('div', {class: 'card-hover'}, el('button', {type: 'button', class: 'use', tabindex: '-1', text: t('g.use'), onclick: use}))),
      el('div', {class: 'card-body'}, el('b', {text: itemTitle(item), title: item.prompt || item.name}),
        el('div', {class: 'card-meta'}, el('span', {text: t(`wf.${wfOfItem(item)}.title`)}),
          item.width && item.height ? el('span', {class: 'card-size', text: `${item.width} × ${item.height}`}) : null)));
    return card;
  }
  const img = el('button', {type: 'button', class: 'card-img checker', 'aria-label': itemTitle(item), onclick: open},
    el('img', {src: item.thumb_url || item.file_url, alt: '', loading: 'lazy', decoding: 'async'}));
  // Icon + label; narrow cards drop the labels (container query), the label stays as tooltip and accessible name.
  const action = (ic, key, onclick, cls) => el('button', {type: 'button', class: cls, title: t(key), 'aria-label': t(key), onclick: event => { event.stopPropagation(); onclick(); }}, icon(ic), el('span', {text: t(key)}));
  const hover = el('div', {class: 'card-hover'},
    action('sparkle', 'card.edit', () => openWithImage('edit', item.name)),
    canUpscale(item) ? action('upscale', 'card.x2', () => openWithImage('upscale', item.name)) : null,
    action('trash', 'card.trash', () => trashImages([item.id]), 'danger'));
  // Picking several: the checkbox still batches, and each card also has a one-click Add.
  const quickAdd = el('div', {class: 'card-hover'}, el('button', {type: 'button', class: 'use', onclick: event => { event.stopPropagation(); addPicked([item.name]); }}, icon('plus'), el('span', {text: t('g.add_one')})));
  card.append(check, el('div', {style: 'position:relative'}, img, gallery.picking ? quickAdd : hover),
    el('div', {class: 'card-body'}, el('b', {text: itemTitle(item), title: item.prompt || item.name}),
      el('div', {class: 'card-meta'}, el('span', {text: t(`wf.${wfOfItem(item)}.title`)}),
        item.width && item.height ? el('span', {class: 'card-size', text: `${item.width} × ${item.height}`}) : null)));
  return card;
}
function toggleSelect(id) {
  gallery.selected.has(id) ? gallery.selected.delete(id) : gallery.selected.add(id);
  const card = document.querySelector(`.card[data-id="${id}"]`);
  if (card) { card.setAttribute('aria-selected', String(gallery.selected.has(id))); card.querySelector('.card-check').setAttribute('aria-checked', String(gallery.selected.has(id))); }
  $('#g-grid').classList.toggle('selecting', gallery.selecting || gallery.selected.size > 0);
  renderSelectionBar();
}
function renderSelectionBar() {
  const n = gallery.selected.size, bar = $('#g-selbar');
  bar.hidden = !n;
  if (!n) return;
  $('#sel-count').textContent = t('g.selected', {n});
  $('#sel-add').hidden = gallery.trashView;
  // While picking references only the add action matters.
  for (const id of ['sel-download', 'sel-trash']) $('#' + id).hidden = gallery.trashView || gallery.picking;
  for (const id of ['sel-restore', 'sel-purge']) $('#' + id).hidden = !gallery.trashView;
  for (const button of bar.querySelectorAll('button')) button.disabled = gallery.busy;
}
function openDetails(id) {
  gallery.detail = id;
  for (const card of $$('.card')) card.classList.toggle('active', card.dataset.id === id);
  renderDetails();
}
function closeDetails() {
  const panel = $('#g-details');
  gallery.detail = null;
  for (const card of $$('.card.active')) card.classList.remove('active');
  if (panel.hidden) return;
  panel.classList.add('closing');
  setTimeout(() => { panel.classList.remove('closing'); if (!gallery.detail) panel.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
}
function renderDetails() {
  const panel = $('#g-details');
  const item = shownItems().find(i => i.id === gallery.detail);
  if (!item) { if (!panel.hidden && !panel.classList.contains('closing')) panel.hidden = true; return; }
  panel.classList.remove('closing');
  panel.hidden = false;
  const trash = gallery.trashView;
  const image = $('#d-image');
  if (image.dataset.id !== item.id) { image.src = trash ? trashThumb(item) : item.thumb_url || item.file_url; image.dataset.id = item.id; image.alt = itemTitle(item); }
  $('#d-prompt').textContent = item.prompt || item.name;
  const zoom = $('.g-details .d-image');
  zoom.onclick = () => openPreview(trash ? trashThumb(item) : item.file_url, [item.width && t('sum.size', {w: item.width, h: item.height}), item.name].filter(Boolean).join(' · '));
  zoom.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom.onclick(); } };
  const rows = [[t('d.workflow'), item.mode ? t(`wf.${wfOfItem(item)}.title`) : '—'],
    [t('d.size'), [item.width && `${item.width} × ${item.height}`, item.size && formatBytes(item.size)].filter(Boolean).join(' · ') || '—']];
  if (!trash) rows.push([t('d.steps_seed'), `${item.num_inference_steps ?? '—'} · ${item.seed ?? '—'}`]);
  if (!trash && item.quality != null) rows.push([t('adv.quality'), qualityText(Number(item.quality))]);
  if (item.seconds > 0) rows.push([t('d.took'), formatDuration(item.seconds)]);
  rows.push([t(trash ? 'd.deleted' : 'd.created'), formatDate(trash ? item.deleted_at : item.created_at)]);
  $('#d-spec').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', {text: k}), el('dd', {text: v})]));
  const normal = [$('.g-details .d-actions:not(.d-actions-1)'), $('.g-details .d-actions-2')];
  const trashRow = $('#d-trash-actions');
  for (const row of normal) row.hidden = trash;
  trashRow.hidden = !trash;
  if (trash) {
    trashRow.replaceChildren(el('button', {type: 'button', class: 'btn btn-ice', title: t('g.restore_to'), onclick: () => restoreImages([item.id])}, icon('restore'), el('span', {text: t('g.restore')})),
      el('button', {type: 'button', class: 'btn btn-danger', onclick: () => purgeImages([item.id])}, icon('trash'), el('span', {text: t('g.delete_forever')})));
    return;
  }
  $('#d-regenerate').onclick = () => reuseSettings(item);
  $('#d-edit').onclick = () => openWithImage('edit', item.name);
  $('#d-inpaint').hidden = !workflowAvailable(WF.inpaint);
  $('#d-inpaint').onclick = () => openWithImage('inpaint', item.name);
  $('#d-upscale').hidden = !canUpscale(item);
  $('#d-upscale').onclick = () => openWithImage('upscale', item.name);
  $('#d-download').href = item.file_url; $('#d-download').download = item.name;
  $('#d-trash').onclick = () => trashImages([item.id]);
}
function reuseSettings(item) {
  const wfId = wfOfItem(item);
  route('create');
  selectWorkflow(workflowAvailable(WF[wfId]) ? wfId : 't2i', false);
  if (wfId === 'rmbg') $('#subject').value = item.prompt || ''; else if (item.prompt) $('#prompt').value = item.prompt;
  if (item.seed != null) $('#seed').value = String(item.seed);
  if (item.num_inference_steps) $('#steps').value = String(item.num_inference_steps);
  if (item.quality != null) setQuality(item.quality);
  if (item.width && item.height) {
    let match = null;
    for (const res of resolutions()) for (const ratio of Object.keys(RATIOS)) {
      const [w, h] = RATIOS[ratio].map(v => Math.round(v * res / 2048 / 32) * 32);
      if (w === item.width && h === item.height) match = [ratio, res];
    }
    if (match) { [state.ratio, state.resolution] = match; $('#custom-size').checked = false; }
    else if (STEPS[state.wf].includes('size')) { $('#custom-size').checked = true; $('#custom-width').value = item.width; $('#custom-height').value = item.height; }
  }
  invalidateEnhancement();
  render();
}
async function changeLibrary(path, ids, options = {}) {
  const result = await postJSON('/api/images/gallery/' + path, {ids, ...options});
  const rows = result.results || [];
  $('#gallery-error').textContent = rows.filter(r => !r.ok).map(r => r.error).join('\n');
  return rows.filter(r => r.ok);
}
async function libraryAction(fn) {
  if (gallery.busy) return;
  gallery.busy = true; renderSelectionBar();
  try { await fn(); } catch (error) { $('#gallery-error').textContent = error.message; }
  finally { gallery.busy = false; gallery.selected.clear(); await loadGallery(); }
}
function trashImages(ids) {
  if (!ids.length) return;
  return libraryAction(async () => {
    const good = await changeLibrary('trash', ids);
    const names = new Set(good.map(r => r.name));
    for (const result of state.results) result.outputs = result.outputs.filter(o => !names.has(o.name));
    state.results = state.results.filter(r => r.outputs.length);
    if (good.length) {
      gallery.lastTrash = good.map(r => r.trash_id).filter(Boolean);
      toast(t('toast.trashed', {n: good.length}), gallery.lastTrash.length ? {label: t('toast.undo'), action: () => restoreImages(gallery.lastTrash.slice())} : null);
    }
    if (gallery.detail && ids.includes(gallery.detail)) closeDetails();
    if (state.page === 'create') render();
  });
}
function restoreImages(ids) {
  if (!ids.length) return;
  return libraryAction(async () => { const good = await changeLibrary('restore', ids); if (good.length) toast(t('toast.restored', {n: good.length})); });
}
async function purgeImages(ids) {
  const one = ids.length === 1;
  if (!ids.length || !await confirmDialog({title: t(one ? 'g.confirm_purge_one' : 'g.confirm_purge', {n: ids.length}), body: t(one ? 'g.confirm_purge_body_one' : 'g.confirm_purge_body'), ok: t('g.delete_forever')})) return;
  return libraryAction(async () => { const good = await changeLibrary('purge', ids, {source: 'trash'}); if (good.length) toast(t('toast.purged', {n: good.length})); if (ids.includes(gallery.detail)) closeDetails(); });
}
$('#g-trash-tab').onclick = async () => { gallery.trashView = true; gallery.selected.clear(); gallery.detail = null; gallery.selecting = false; renderGallery(); await loadGallery(); };
function syncSearchClear() { $('#g-search-clear').hidden = !$('#g-search').value; }
$('#g-search').addEventListener('input', event => { gallery.search = event.target.value; syncSearchClear(); renderGallery(); });
$('#g-search-clear').addEventListener('mousedown', event => event.preventDefault());
$('#g-search-clear').addEventListener('click', () => {
  $('#g-search').value = ''; gallery.search = ''; syncSearchClear(); renderGallery(); $('#g-search').focus();
});
function setMobileSearch(open) {
  $('.g-rail').classList.toggle('searching', open);
  $('#g-search-toggle').setAttribute('aria-expanded', String(open));
  if (open) $('#g-search').focus();
}
$('#g-search-toggle').addEventListener('click', () => setMobileSearch(true));
$('#g-search-close').addEventListener('click', () => {
  if ($('#g-search').value) { $('#g-search').value = ''; gallery.search = ''; syncSearchClear(); renderGallery(); }
  setMobileSearch(false);
  $('#g-search-toggle').focus();
});
$('#g-search').addEventListener('blur', () => { if (!$('#g-search').value.trim()) setMobileSearch(false); });
$('#g-search').addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !$('.g-rail').classList.contains('searching')) return;
  if ($('#g-search').value) { $('#g-search').value = ''; gallery.search = ''; syncSearchClear(); renderGallery(); }
  setMobileSearch(false);
  $('#g-search-toggle').focus();
});
$('#g-sort').onchange = event => { gallery.sort = event.target.value; renderGallery(); };
$('#g-select-toggle').onclick = () => {
  if (gallery.picking) { route('create'); return; } // Cancel: back to the workflow, nothing changed
  gallery.selecting = !gallery.selecting; if (!gallery.selecting) { gallery.selected.clear(); gallery.picking = false; } renderGallery(); };
$('#g-select-all').onclick = () => {
  const items = shownItems(), all = items.every(item => gallery.selected.has(item.id));
  for (const item of items) all ? gallery.selected.delete(item.id) : gallery.selected.add(item.id);
  renderGallery();
};
$('#sel-clear').onclick = () => { gallery.selected.clear(); gallery.selecting = false; renderGallery(); };
$('#sel-trash').onclick = () => trashImages([...gallery.selected]);
$('#sel-restore').onclick = () => restoreImages([...gallery.selected]);
$('#sel-purge').onclick = () => purgeImages([...gallery.selected]);
$('#sel-download').onclick = () => { for (const item of shownItems().filter(i => gallery.selected.has(i.id))) el('a', {href: item.file_url, download: item.name}).click(); };
// Picking for one slot (Replace, or a workflow that takes one image) needs one click, no confirm bar.
function pickingOne() { return gallery.picking && !gallery.trashView && gallery.pickTarget !== 'extra' && (typeof gallery.pickTarget === 'number' || WF[state.wf].images !== 'many'); }
$('#sel-add').onclick = () => addPicked(shownItems().filter(i => gallery.selected.has(i.id)).map(i => i.name));
async function addPicked(names) {
  const pickTarget = gallery.pickTarget; gallery.pickTarget = null; // route() below ends picking
  const target = WF[state.wf].images === 0 ? 'edit' : state.wf;
  route('create');
  if (target !== state.wf) selectWorkflow(target, false);
  const before = state.refs.length;
  await addGalleryReferences(names, pickTarget ?? (WF[state.wf].images === 'masked' && state.refs.length ? 'extra' : 'source'));
  if (state.refs.length > before) toast(t('toast.added', {n: state.refs.length - before}));
  else if (pickTarget != null && names.length) toast(t('toast.replaced'));
};
$('#d-close').onclick = closeDetails;
$('#g-details-scrim').onclick = closeDetails;

/* ---------------- Render ---------------- */
function render() {
  renderTopbar();
  if (state.page === 'create') { renderWorkflows(); renderSettings(); renderCanvas(); }
  else renderGallery();
}

/* ---------------- Boot ---------------- */
(function boot() {
  try { const saved = localStorage.getItem('frosty.workflow'); if (WF[saved]) state.wf = saved; } catch {}
  syncLangMenu();
  applyI18n();
  route(location.pathname.startsWith('/image/gallery') ? 'gallery' : 'create', false);
  refreshHealth();
  refreshMemory();
  loadGallery();
  try {
    const saved = JSON.parse(localStorage.getItem('frosty.imageJob') || 'null');
    if (saved && /^img_[a-f0-9]{24}$/.test(saved.id)) { state.job = saved.id; state.jobKind = saved.kind || 'image'; state.jobMeta = saved.meta || {wf: state.wf}; watchJob(); }
  } catch { try { localStorage.removeItem('frosty.imageJob'); } catch {} }
})();
