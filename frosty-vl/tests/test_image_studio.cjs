const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

// Mirrors what server/comfy_image_serve.py reports for Qwen Image 2.1 Turbo + SeedVR2.
const HEALTH = {
  ready: true, reachable: true,
  capabilities: ['text_to_image', 'image_edit', 'multi_reference', 'transparent_png', 'transparent_edit',
    'subject_extraction', 'mask_edit', 'annotation_edit', 'upscale'],
  prompt_enhancement: {t2i: true, edit: true},
  controls: {max_references: 16, max_references_by_mode: {masked: 15}, resolutions: [384, 512, 1024, 2048],
    resolution_default: 512, steps: {min: 1, default: 6}, guidance: {min: 1, max: 1, default: 1},
    negative_prompt: false, upscale: {label: 'SeedVR2 3B', scale: 2, max_source_pixels: 1048576,
      scales: [{scale: 2, max_source_pixels: 1048576}, {scale: 4, max_source_pixels: 262144}]}},
};
const PHOTO = {id: 'image_' + 'a'.repeat(32), name: 'fixture.png', prompt: 'A blue square', mode: 'generate',
  created_at: 1, file_url: '/api/images/files/fixture.png', thumb_url: '/api/images/thumbs/fixture.png', width: 256, height: 256};

async function studio({url = 'http://localhost/image', health = HEALTH, lang = 'en', job} = {}) {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/image_studio.html'), 'utf8'), {url, runScripts: 'outside-only'});
  const w = dom.window, requests = [];
  w.localStorage.setItem('frosty_lang', lang);
  w.localStorage.setItem('frosty.intro.t2i', 'off');
  w.setInterval = () => 0;
  w.requestAnimationFrame = fn => setTimeout(fn, 0);
  w.matchMedia = () => ({matches: true, addEventListener() {}});
  w.confirm = () => { throw new Error('native confirm must not be used'); };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => ({clearRect() {}, drawImage() {}, fillRect() {}, getImageData: () => ({data: []}), putImageData() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {}, ellipse() {}});
  let trashed = false;
  w.fetch = async (path, options = {}) => {
    const payload = options.body ? JSON.parse(options.body) : null;
    requests.push({url: path, payload});
    let data = {}, status = 200;
    if (path === '/api/images/health') data = health;
    else if (path === '/api/system/memory') data = {ok: true, total_bytes: 16 * 2 ** 30, used_bytes: 8 * 2 ** 30};
    else if (path === '/api/images/gallery') data = {ok: true, count: trashed ? 0 : 1, items: trashed ? [] : [PHOTO], trash_count: trashed ? 1 : 0};
    else if (path === '/api/images/gallery/trash' && payload) { trashed = true; data = {ok: true, results: [{ok: true, name: 'fixture.png', trash_id: 'b'.repeat(32)}]}; }
    else if (path === '/api/images/gallery/trash') data = {ok: true, items: trashed ? [{id: 'b'.repeat(32), name: 'fixture.png', deleted_at: 1, size_bytes: 2048}] : []};
    else if (path === '/api/images/gallery/restore') { trashed = false; data = {ok: true, results: [{ok: true, name: 'fixture.png'}]}; }
    else if (path === '/api/images/gallery/purge') { trashed = false; data = {ok: true, results: [{ok: true, name: 'fixture.png', state: 'purged'}]}; }
    else if (path === '/api/images/jobs' || path === '/api/images/upscale') data = {id: 'img_' + 'c'.repeat(24)};
    else if (path.startsWith('/api/images/jobs/')) data = job || {status: 'running', stage: 'Sampling', created_at: Date.now() / 1000};
    else status = 404;
    return {ok: status < 400, status, json: async () => data, blob: async () => new w.Blob(['x'], {type: 'image/png'})};
  };
  const context = dom.getInternalVMContext();
  for (const file of ['ui/ui_select.js', 'ui/ui_tooltip.js', 'ui/image_studio_i18n.js', 'ui/image_studio.js'])
    new vm.Script(fs.readFileSync(path.join(root, file), 'utf8'), {filename: file}).runInContext(context);
  // Real decoding is covered in the browser; here we only check user flow and submitted payloads.
  w.eval('readReference=async file=>({name:file.name,data:"data:"+file.name,width:file.width||256,height:file.height||256})');
  await settle(); await settle();
  const $ = selector => w.document.querySelector(selector);
  return {w, $, requests, close: () => w.close()};
}

// The drop zone (or Add images once there are images) opens Gallery / Upload; choose Gallery.
function openGalleryPicker($) {
  const opener = $('#dropzone').hidden ? $('#add-images') : $('#dropzone');
  opener.click();
  $('#replace-menu button').click();
}

test('three languages carry the same keys', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'ui/image_studio_i18n.js'), 'utf8') + ';this.I18N=I18N', sandbox);
  const keys = Object.keys(sandbox.I18N.en).sort();
  for (const lang of ['zh-Hant', 'zh-Hans']) assert.deepEqual(Object.keys(sandbox.I18N[lang]).sort(), keys, lang);
});

test('three languages match in shape and placeholders, and Chinese uses the right quotes', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'ui/image_studio_i18n.js'), 'utf8') + ';this.I18N=I18N', sandbox);
  const {en} = sandbox.I18N;
  const shape = v => JSON.stringify(v, (k, x) => typeof x === 'string' ? 's' : x);
  const holes = v => JSON.stringify((JSON.stringify(v).match(/\{\w+\}/g) || []).sort());
  for (const lang of ['zh-Hant', 'zh-Hans']) {
    for (const [key, value] of Object.entries(sandbox.I18N[lang])) {
      assert.equal(shape(value), shape(en[key]), `${lang} ${key} shape`);
      assert.equal(holes(value), holes(en[key]), `${lang} ${key} placeholders`);
      if (lang === 'zh-Hans') assert.ok(!/[「」]/.test(JSON.stringify(value)), `${key}: zh-Hans uses “” not 「」`);
      if (lang === 'zh-Hant') assert.ok(!/[“”]/.test(JSON.stringify(value)), `${key}: zh-Hant uses 「」 not “”`);
    }
  }
});

test('every data-i18n key in the page exists', () => {
  const html = fs.readFileSync(path.join(root, 'ui/image_studio.html'), 'utf8');
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'ui/image_studio_i18n.js'), 'utf8') + ';this.I18N=I18N', sandbox);
  const used = [...html.matchAll(/data-i18n(?:-placeholder|-title|-aria)?="([^"]+)"/g)].map(m => m[1]);
  assert.ok(used.length > 50);
  for (const key of used) assert.ok(key in sandbox.I18N.en, key);
});

test('seven workflows, no Video tab, and a disabled CTA that says what is missing', async () => {
  const {$, w, close} = await studio();
  try {
    assert.equal(w.document.querySelectorAll('#workflow-list button.wf').length, 7);
    assert.equal(w.document.querySelector('a[href="/video"]'), null);
    assert.equal($('#generate').dataset.state, 'needed');
    assert.equal($('#cta-label').textContent, 'Still needed: prompt');
    $('#prompt').value = 'A tiny greenhouse'; $('#prompt').dispatchEvent(new w.Event('input'));
    assert.equal($('#generate').dataset.state, 'ready');
    assert.equal($('#cta-label').textContent, 'Generate image');
  } finally { close(); }
});

test('Turbo payload uses health defaults: 512, six steps, guidance 1, no negative prompt', async () => {
  const {$, w, requests, close} = await studio();
  try {
    assert.equal($('#steps').value, '6');
    assert.equal($('#guidance').min, '1'); assert.equal($('#guidance').max, '1');
    $('#prompt').value = 'A tiny greenhouse'; $('#negative').value = 'blurry';
    $('#auto-enhance').checked = false;
    await w.eval('generate()');
    const payload = requests.find(r => r.url === '/api/images/jobs').payload;
    assert.equal(payload.mode, 'generate');
    assert.deepEqual([payload.width, payload.height], [512, 512]);
    assert.equal(payload.num_inference_steps, 6);
    assert.equal(payload.true_cfg_scale, 1);
    assert.equal(payload.negative_prompt, '');
    assert.deepEqual(payload.images_b64, []);
  } finally { close(); }
});

test('Edit & combine takes sixteen images in order and refuses more', async () => {
  const {$, w, requests, close} = await studio();
  try {
    w.eval('selectWorkflow("edit")');
    assert.match($('#cta-label').textContent, /^Still needed: images/);
    await w.eval('addFiles(Array.from({length:16},(_,i)=>({name:"ref"+i+".png"})))');
    assert.equal(w.eval('state.refs.length'), 16);
    await w.eval('addFiles([{name:"overflow.png"}])');
    assert.equal(w.eval('state.refs.length'), 16);
    $('#prompt').value = 'Put them on a table'; $('#auto-enhance').checked = false;
    await w.eval('generate()');
    const payload = requests.find(r => r.url === '/api/images/jobs').payload;
    assert.equal(payload.mode, 'edit');
    assert.deepEqual(payload.images_b64.slice(0, 2), ['data:ref0.png', 'data:ref1.png']);
    assert.equal(payload.images_b64.length, 16);
  } finally { close(); }
});

test('Inpaint needs a painted area before it can run', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("inpaint")');
    await w.eval('addFiles([{name:"room.png"}])');
    $('#prompt').value = 'A plant';
    w.eval('updateCTA()');
    assert.equal($('#cta-label').textContent, 'Still needed: painted area');
  } finally { close(); }
});

test('Upscale ×2 by default, limited to 1 MP, and sends no prompt or steps', async () => {
  const {$, w, requests, close} = await studio();
  try {
    w.eval('selectWorkflow("upscale")');
    assert.equal(w.document.querySelector('[data-step="prompt"]').hidden, true);
    await w.eval('addFiles([{name:"big.png",width:1536,height:1024}])');
    assert.match($('#cta-label').textContent, /^Still needed: /);
    assert.deepEqual(Array.from(w.eval('shrinkTarget()')), [1254, 836]);
    w.eval('state.refs=[{name:"ok.png",data:"data:ok",width:1024,height:1024,galleryName:"ok.png"}];render()');
    assert.equal($('#cta-label').textContent, 'Upscale ×2');
    await w.eval('generate()');
    assert.deepEqual(requests.find(r => r.url === '/api/images/upscale').payload, {name: 'ok.png', scale: 2});
  } finally { close(); }
});

test('Remove background sends the subject name as the prompt', async () => {
  const {$, w, requests, close} = await studio();
  try {
    w.eval('selectWorkflow("rmbg")');
    await w.eval('addFiles([{name:"fox.png"}])');
    assert.equal($('#cta-label').textContent, 'Still needed: subject name');
    $('#subject').value = 'red fox';
    await w.eval('generate()');
    const payload = requests.find(r => r.url === '/api/images/jobs').payload;
    assert.equal(payload.mode, 'extract');
    assert.equal(payload.prompt, 'red fox');
  } finally { close(); }
});

test('out-of-memory failure offers a retry one size smaller', async () => {
  const {$, w, close} = await studio({job: {status: 'error', error: 'MPS backend out of memory', created_at: 1}});
  try {
    w.eval('state.resolution=2048');
    $('#prompt').value = 'A tiny greenhouse'; $('#auto-enhance').checked = false;
    await w.eval('generate()');
    await w.eval('watchJob()');
    assert.equal($('#error-card').hidden, false);
    assert.match($('#retry-smaller').textContent, /1K \(1024 × 1024\)/);
  } finally { close(); }
});

test('language menu switches copy and remembers the choice', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('setLang("zh-Hant")');
    assert.equal(w.document.documentElement.lang, 'zh-Hant');
    assert.equal($('#lang-current').textContent, '繁中');
    assert.equal($('#cta-label').textContent, '尚缺：提示詞');
    w.eval('setLang("zh-Hans")');
    assert.equal($('#lang-current').textContent, '简中');
    assert.equal(w.localStorage.getItem('frosty_lang'), 'zh-Hans');
  } finally { close(); }
});

test('gallery is its own page; trash and restore use backend IDs', async () => {
  const {$, w, requests, close} = await studio({url: 'http://localhost/image/gallery'});
  try {
    assert.equal($('#page-gallery').hidden, false);
    assert.equal(w.document.querySelectorAll('#g-grid img[loading="lazy"][decoding="async"]').length, 1);
    await w.eval(`trashImages(["${PHOTO.id}"])`);
    assert.deepEqual(requests.find(r => r.url === '/api/images/gallery/trash' && r.payload).payload.ids, [PHOTO.id]);
    await w.eval(`restoreImages(["${'b'.repeat(32)}"])`);
    assert.deepEqual(requests.find(r => r.url === '/api/images/gallery/restore').payload.ids, ['b'.repeat(32)]);
  } finally { close(); }
});

test('Delete forever asks in an in-app dialog and only purges on confirm', async () => {
  const {$, w, requests, close} = await studio({url: 'http://localhost/image/gallery'});
  try {
    const purges = () => requests.filter(r => r.url === '/api/images/gallery/purge').length;
    let pending = w.eval(`purgeImages(["${'b'.repeat(32)}"])`);
    await settle();
    assert.equal($('#confirm').hidden, false);
    assert.equal($('#confirm-title').textContent, 'Delete this image forever?');
    assert.equal(w.document.activeElement.id, 'confirm-cancel');
    $('#confirm-cancel').click(); await pending;
    assert.equal(purges(), 0);
    pending = w.eval(`purgeImages(["${'b'.repeat(32)}","${'d'.repeat(32)}"])`);
    await settle();
    assert.equal($('#confirm-title').textContent, 'Delete 2 images forever?');
    $('#confirm-ok').click(); await pending;
    assert.equal(purges(), 1);
    assert.deepEqual(requests.find(r => r.url === '/api/images/gallery/purge').payload, {ids: ['b'.repeat(32), 'd'.repeat(32)], source: 'trash'});
  } finally { close(); }
});

test('intro opens once per workflow with "Don’t show again" ticked by default', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("edit", true)');
    assert.equal($('#intro').hidden, false);
    assert.equal($('#intro-dont-show').checked, true);
    w.eval('closeIntro()');
    assert.equal(w.localStorage.getItem('frosty.intro.v2.edit'), 'off');
    w.eval('selectWorkflow("upscale", true)');
    $('#intro-dont-show').checked = false;
    w.eval('closeIntro()');
    assert.equal(w.localStorage.getItem('frosty.intro.v2.upscale'), 'on');
    w.eval('openIntro()');
    assert.equal($('#intro-dont-show').checked, false);
  } finally { close(); }
});

test('old auto-saved "keep showing" values do not untick the intro box', async () => {
  const {$, w, close} = await studio();
  try {
    w.localStorage.setItem('frosty.intro.markup', 'on');
    w.localStorage.setItem('frosty.intro.rmbg', 'off');
    w.eval('selectWorkflow("markup", true)');
    assert.equal($('#intro').hidden, false);
    assert.equal($('#intro-dont-show').checked, true);
    w.eval('closeIntro()');
    w.eval('selectWorkflow("rmbg", true)');
    assert.equal(w.eval('introDismissed("rmbg")'), true);
  } finally { close(); }
});

test('closing an intro never opens the file chooser', async () => {
  const {$, w, close} = await studio();
  try {
    let opened = 0;
    $('#file-input').click = () => { opened++; };
    w.eval('selectWorkflow("markup", true)');
    assert.equal($('#intro').hidden, false);
    w.eval('closeIntro()');
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.equal(opened, 0);
  } finally { close(); }
});

test('Upscale ×4 uses its own 0.25 MP source limit from health', async () => {
  const {$, w, requests, close} = await studio();
  try {
    w.eval('selectWorkflow("upscale")');
    const chips = () => [...w.document.querySelectorAll('#upscale-scales .chip')];
    assert.deepEqual(chips().map(c => c.textContent), ['×2', '×4']);
    w.eval('state.refs=[{name:"a.png",data:"data:a",width:1024,height:1024,galleryName:"a.png"}];render()');
    assert.equal($('#cta-label').textContent, 'Upscale ×2');
    chips()[1].click();
    assert.equal($('#cta-label').textContent, 'Still needed: shrink image to ≤ 0.25 MP');
    assert.deepEqual(Array.from(w.eval('shrinkTarget()')), [512, 512]);
    w.eval('state.refs=[{name:"s.png",data:"data:s",width:512,height:512,galleryName:"s.png"}];render()');
    assert.equal($('#cta-label').textContent, 'Upscale ×4');
    assert.match($('#upscale-spec').textContent, /2048 × 2048/);
    await w.eval('generate()');
    assert.deepEqual(requests.find(r => r.url === '/api/images/upscale').payload, {name: 's.png', scale: 4});
  } finally { close(); }
});

test('finished jobs and gallery details show the time taken', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval(`state.results=[{id:'r1',wf:state.wf,outputs:[{name:'a.png',width:512,height:512,seed:1}],steps:8,seconds:478.6}];render()`);
    assert.match($('#results .result-took').textContent, /took 7 min 59 s/);
    assert.deepEqual([...w.document.querySelectorAll('#results .result-main .btn')].map(b => b.textContent), ['Regenerate', 'Upscale', 'Download']);
    assert.equal($('#results .result-main .btn-ice').textContent, 'Regenerate');
    assert.deepEqual([...w.document.querySelectorAll('#results .result-more .btn')].map(b => b.textContent), ['Edit this', 'Inpaint']);
    $('#results .result-frame').click();
    assert.equal($('#preview').hidden, false);
    assert.match($('#preview-image').src, /\/api\/images\/files\/a\.png$/);
    assert.equal($('#preview-caption').textContent, '512 × 512 · a.png');
    assert.equal(w.eval('formatDuration(42.4)'), '42 s');
  } finally { close(); }
});

test('add buttons are disabled with a tooltip at the image limit', async () => {
  const {$, w, close} = await studio();
  try {
    let opened = 0;
    $('#file-input').click = () => { opened++; };
    w.eval('selectWorkflow("edit")');
    w.eval(`state.refs=Array.from({length:maxRefs()},(_, i)=>({name:'r'+i+'.png',data:'data:x',width:64,height:64}));render()`);
    const add = $('#add-images');
    assert.equal(add.hidden, false);
    assert.equal(add.getAttribute('aria-disabled'), 'true');
    assert.match(add.title, /Limit reached: up to \d+ images/);
    add.click();
    assert.equal(opened, 0);
    w.eval('state.refs.pop();render()');
    assert.equal(add.getAttribute('aria-disabled'), 'false');
    assert.equal(add.title, '');
  } finally { close(); }
});

test('intro demos show real images, every image exists, and the prompt reads like an input box', async () => {
  const {$, w, close} = await studio();
  try {
    assert.equal($('#model-tag'), null);
    for (const id of ['t2i', 'trans', 'edit', 'inpaint', 'markup', 'rmbg', 'upscale']) {
      w.eval(`selectWorkflow("${id}", true); openIntro()`);
      const imgs = [...$('#intro-demo').querySelectorAll('img')];
      assert.ok(imgs.length > 0, id);
      for (const img of imgs) {
        const src = img.getAttribute('src');
        assert.match(src, /^\/intro\/[a-z0-9_]+\.webp$/);
        assert.ok(fs.existsSync(path.join(root, 'ui', src)), src);
      }
      assert.equal($('#intro-demo').querySelector('svg:not(.ic)'), null, id);
      w.eval('closeIntro()');
    }
    w.eval('selectWorkflow("inpaint", true); openIntro()');
    const prompt = $('#intro-demo .demo-prompt');
    assert.equal(prompt.querySelector('.demo-quote').textContent, 'A small potted succulent in a white ceramic pot');
    assert.equal(prompt.querySelector('.demo-prompt-foot span').textContent, '9 words');
    assert.ok(prompt.querySelector('.demo-send svg'));
    w.eval('closeIntro()');
  } finally { close(); }
});

test('intro prompt counts characters for Chinese', async () => {
  const {$, w, close} = await studio({lang: 'zh-Hant'});
  try {
    w.eval('selectWorkflow("rmbg", true)');
    assert.equal($('#intro-demo .demo-quote').textContent, '小熊貓');
    assert.equal($('#intro-demo .demo-prompt-foot span').textContent, '3 字');
  } finally { close(); }
});

test('Cmd/Ctrl+Z undoes and Shift+Cmd+Z / Ctrl+Y redo painting, but leave text fields alone', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("inpaint")');
    await w.eval('addFiles([{name:"room.png"}])');
    assert.equal($('#editor').hidden, false);
    // press() returns false when the shortcut was handled (default prevented).
    const press = (init, target = w.document.body) => target.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'z', bubbles: true, cancelable: true, ...init}));
    assert.equal(press({metaKey: true}), false);
    assert.equal(press({ctrlKey: true}), false);
    assert.equal(press({metaKey: true, shiftKey: true}), false);
    assert.equal(press({ctrlKey: true, key: 'y'}), false);
    assert.equal(press({altKey: true, metaKey: true}), true);
    $('#prompt').focus();
    assert.equal(press({metaKey: true}, $('#prompt')), true);
  } finally { close(); }
});

test('Mark up offers one prompt chip per kind of mark; undo takes it away', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("markup")');
    await w.eval('addFiles([{name:"room.png",width:512,height:512}])');
    const paint = $('#paint');
    paint.getBoundingClientRect = () => ({left: 0, top: 0, width: 256, height: 256});
    w.HTMLCanvasElement.prototype.setPointerCapture = () => {};
    const stroke = (x1, y1, x2, y2) => {
      for (const [type, x, y] of [['pointerdown', x1, y1], ['pointermove', x2, y2], ['pointerup', x2, y2]])
        paint.dispatchEvent(new w.MouseEvent(type, {clientX: x, clientY: y, bubbles: true}));
    };
    const chips = () => [...$('#insert-chips').children].map(b => b.textContent);
    w.eval('state.marks = 1'); // jsdom has no pixels to measure
    paint.dispatchEvent(new w.MouseEvent('pointerdown', {clientX: 10, clientY: 10, bubbles: true}));
    paint.dispatchEvent(new w.MouseEvent('pointerup', {clientX: 10, clientY: 10, bubbles: true}));
    assert.equal(w.eval('JSON.stringify(state.markLog)'), '[]', 'a click without a drag draws no circle');
    stroke(20, 20, 80, 80);
    w.eval('state.marks = 1; render()');
    assert.deepEqual(chips(), ['+ red circle']);
    w.eval('state.color = "#5CC8F0"; state.tool.markup = "arrow"');
    stroke(100, 100, 150, 120);
    w.eval('state.marks = 1; render()');
    assert.deepEqual(chips(), ['+ red circle', '+ blue arrow']);
    $('#insert-chips').children[1].click();
    assert.equal($('#prompt').value, 'the blue arrow');
    $('#undo').click();
    w.eval('state.marks = 1; render()');
    assert.deepEqual(chips(), ['+ red circle']);
  } finally { close(); }
});

test('canvas toolbar has no Upload mask; the Inpaint settings step keeps it', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("inpaint")');
    await w.eval('addFiles([{name:"room.png"}])');
    assert.equal($('#editor').querySelector('#mask-upload'), null);
    assert.equal($('#mask-upload').textContent, 'Upload');
    assert.equal($('#toolbar-colors').hidden, true);
  } finally { close(); }
});

test('a wrong-size mask shows its error inside the Paint step, not under the button', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("inpaint")');
    await w.eval('addFiles([{name:"room.png",width:512,height:512}])');
    w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
    w.eval('loadImage = async () => ({naturalWidth: 300, naturalHeight: 200})');
    await $('#mask-input').onchange({target: {files: [{}], value: ''}});
    assert.equal($('#mask-error').hidden, false);
    assert.equal($('#mask-error').textContent, 'This mask is 300 × 200. It must match the image: 512 × 512.');
    assert.ok($('[data-step="paint"]').contains($('#mask-error')));
    assert.equal($('#form-error').textContent, '');
  } finally { close(); }
});

test('Brush and Eraser show an outline the size of the stroke; Circle keeps the crosshair', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('selectWorkflow("inpaint")');
    await w.eval('addFiles([{name:"room.png",width:512,height:512}])');
    const paint = $('#paint');
    paint.getBoundingClientRect = () => ({left: 0, top: 0, width: 256, height: 256});
    $('#brush-size').value = '40';
    const move = () => paint.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 100, clientY: 80, bubbles: true}));
    move();
    const cursor = $('#brush-cursor');
    assert.equal(cursor.hidden, false);
    assert.equal(cursor.style.width, '20px');
    assert.deepEqual([cursor.style.left, cursor.style.top], ['100px', '80px']);
    assert.equal($('#surface').dataset.cursor, 'sized');
    w.eval('state.tool.inpaint = "eraser"; render()');
    move();
    assert.equal(cursor.hidden, false);
    assert.ok(cursor.classList.contains('eraser'));
    w.eval('state.tool.inpaint = "circle"; render()');
    assert.equal(cursor.hidden, true);
    assert.equal($('#surface').dataset.cursor, '');
    paint.dispatchEvent(new w.MouseEvent('pointerleave'));
  } finally { close(); }
});

test('Replace opens a menu: Upload file or From Gallery, and a Gallery pick replaces the image', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('fetchGalleryRef = async name => ({name, data: "data:" + name, width: 256, height: 256, galleryName: name})');
    for (const wf of ['upscale', 'inpaint']) {
      w.eval(`selectWorkflow("${wf}")`);
      await w.eval('addFiles([{name:"first.png",width:256,height:256}])');
      assert.equal($('#source-actions').hidden, true, wf);
      const replace = $('#slots [aria-haspopup="menu"]');
      replace.click();
      const items = [...w.document.querySelectorAll('#replace-menu [role="menuitem"]')].map(b => b.textContent);
      assert.equal(JSON.stringify(items), '["From Gallery","Upload file"]', wf);
      assert.equal(replace.getAttribute('aria-expanded'), 'true');
      w.eval('render()'); // a background refresh must not close it
      assert.notEqual($('#replace-menu'), null, wf);
      w.document.querySelectorAll('#replace-menu [role="menuitem"]')[0].click();
      assert.equal($('#replace-menu'), null);
      await settle(); await settle();
      w.eval(`gallery.selected = new Set(["${'image_' + 'a'.repeat(32)}"])`);
      await $('#sel-add').onclick();
      assert.equal(w.eval('JSON.stringify(state.refs.map(r => r.name))'), '["fixture.png"]', wf);
    }
    // Escape closes the menu.
    $('#slots [aria-haspopup="menu"]').click();
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    assert.equal($('#replace-menu'), null);
  } finally { close(); }
});

test('Text to image is the automatic mode: optional references switch the request to edit', async () => {
  const {$, w, requests, close} = await studio();
  try {
    w.eval('selectWorkflow("t2i")');
    assert.equal($('[data-step="source"]').hidden, false);
    assert.equal($('#source-title').textContent, 'Reference images');
    w.eval('state.health.controls.edit_reference_resolution = 512');
    $('#prompt').value = 'a red panda'; $('#auto-enhance').checked = false;
    await w.eval('generate()');
    let payload = requests.filter(r => r.url === '/api/images/jobs').at(-1).payload;
    assert.equal(payload.mode, 'generate'); assert.equal(payload.images_b64.length, 0);
    w.eval('state.job = null; state.results = []; render()');
    await w.eval('addFiles([{name:"a.png",width:256,height:256},{name:"b.png",width:256,height:256}])');
    assert.match($('#cta-label').textContent, /^Generate/);
    assert.equal($('[data-step="size"]').hidden, false);
    assert.equal($('#size-locked').hidden, false); assert.equal($('#size-presets').hidden, true);
    assert.equal($('#size-locked-value').textContent, '512 × 512');
    await w.eval('generate()');
    payload = requests.filter(r => r.url === '/api/images/jobs').at(-1).payload;
    assert.equal(payload.mode, 'edit'); assert.equal(payload.images_b64.length, 2);
  } finally { close(); }
});

test('picking one image from the Gallery takes one click, no checkbox or confirm bar', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('fetchGalleryRef = async name => ({name, data: "data:" + name, width: 256, height: 256, galleryName: name})');
    w.eval('selectWorkflow("upscale")');
    openGalleryPicker($);
    await settle(); await settle();
    assert.equal($('#g-grid').classList.contains('pick-one'), true);
    assert.equal($('#g-grid .card-check'), null);
    assert.equal($('#g-select-toggle').textContent, 'Cancel');
    $('#g-grid .card-img').click();
    await settle(); await settle();
    assert.equal(w.eval('state.page'), 'create');
    assert.equal(w.eval('JSON.stringify(state.refs.map(r => r.name))'), '["fixture.png"]');
    // Multi-image workflows keep the checkbox picker.
    w.eval('selectWorkflow("edit")');
    openGalleryPicker($);
    await settle(); await settle();
    assert.equal($('#g-grid').classList.contains('pick-one'), false);
    assert.notEqual($('#g-grid .card-check'), null);
    $('#g-select-toggle').click();
    assert.equal(w.eval('state.page'), 'create');
  } finally { close(); }
});

test('selects use the themed menu and keep the native select in sync', async () => {
  const {$, w, close} = await studio();
  try {
    const select = $('#g-sort'), trigger = select.previousElementSibling;
    assert.equal(trigger.className, 'select-trigger');
    assert.equal(trigger.textContent, 'Newest first');
    let changes = 0; select.addEventListener('change', () => changes++);
    trigger.click();
    const options = [...w.document.querySelectorAll('.select-menu [role=option]')];
    assert.equal(JSON.stringify(options.map(o => o.textContent)), '["Newest first","Oldest first"]');
    assert.equal(options[0].getAttribute('aria-selected'), 'true');
    options[1].click();
    assert.equal(select.value, 'old'); assert.equal(changes, 1);
    assert.equal(trigger.textContent, 'Oldest first');
    assert.equal(w.document.querySelector('.select-menu'), null);
    select.value = 'new'; // programmatic set updates the label
    assert.equal(trigger.textContent, 'Newest first');
    trigger.click();
    w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    assert.equal(w.document.querySelector('.select-menu'), null);
    assert.equal(w.document.activeElement, trigger);
  } finally { close(); }
});

test('Quick start presets show real renders that exist', async () => {
  const {$, close} = await studio();
  try {
    const srcs = [...$('#presets').querySelectorAll('img')].map(img => img.getAttribute('src'));
    assert.equal(srcs.length, 3);
    for (const src of srcs) assert.ok(fs.existsSync(path.join(root, 'ui', src)), src);
  } finally { close(); }
});

test('an intro whose "Do not show again" was unticked opens every time the workflow is picked', async () => {
  const {$, w, close} = await studio();
  try {
    w.localStorage.clear();
    w.eval('selectWorkflow("upscale", true)');
    assert.equal($('#intro').hidden, false);
    $('#intro-dont-show').checked = false;
    w.eval('closeIntro()'); $('#intro').hidden = true;
    w.eval('selectWorkflow("t2i", true)'); if (!$('#intro').hidden) { w.eval('closeIntro()'); $('#intro').hidden = true; }
    w.eval('selectWorkflow("upscale", true)');
    assert.equal($('#intro').hidden, false, 'reopens after unticking');
    $('#intro-dont-show').checked = true;
    w.eval('closeIntro()'); $('#intro').hidden = true;
    w.eval('selectWorkflow("t2i", true)'); if (!$('#intro').hidden) { w.eval('closeIntro()'); $('#intro').hidden = true; }
    w.eval('selectWorkflow("upscale", true)');
    assert.equal($('#intro').hidden, true, 'stays closed once ticked');
  } finally { close(); }
});

test('the workflow dropdown shows sidebar icons and Create / Edit / Enhance groups', async () => {
  const {$, w, close} = await studio();
  try {
    const trigger = $('#workflow-select').previousElementSibling;
    assert.equal(trigger.querySelector('use').getAttribute('href'), '#ic-type');
    trigger.click();
    const menu = w.document.querySelector('.select-menu');
    assert.equal(JSON.stringify([...menu.querySelectorAll('.select-group')].map(g => g.textContent)), '["Create","Edit","Enhance"]');
    const inpaint = [...menu.querySelectorAll('[role=option]')].find(o => o.textContent === 'Inpaint');
    assert.equal(inpaint.querySelector('use').getAttribute('href'), '#ic-brush');
    inpaint.click();
    assert.equal(w.eval('state.wf'), 'inpaint');
    assert.equal($('#workflow-select').previousElementSibling.querySelector('use').getAttribute('href'), '#ic-brush');
  } finally { close(); }
});

test('picking several images: each card has a one-click Add that adds it right away', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('fetchGalleryRef = async name => ({name, data: "data:" + name, width: 256, height: 256, galleryName: name})');
    w.eval('selectWorkflow("edit")');
    openGalleryPicker($);
    await settle(); await settle();
    assert.notEqual($('#g-grid .card-check'), null);
    $('#g-grid .card-hover button.use').click();
    await settle(); await settle();
    assert.equal(w.eval('state.page'), 'create');
    assert.equal(w.eval('JSON.stringify(state.refs.map(r => r.name))'), '["fixture.png"]');
  } finally { close(); }
});

test('hover shows a themed tooltip instead of the native title popup', async () => {
  const {$, w, close} = await studio();
  try {
    const button = $('#d-close');
    const label = button.title;
    assert.ok(label);
    button.dispatchEvent(new w.PointerEvent('pointerover', {bubbles: true, pointerType: 'mouse'}));
    assert.equal(button.hasAttribute('title'), false);
    await new Promise(r => setTimeout(r, 400));
    const tip = w.document.querySelector('.tooltip');
    assert.equal(tip?.textContent, label);
    button.dispatchEvent(new w.PointerEvent('pointerout', {bubbles: true, relatedTarget: w.document.body}));
    assert.equal(w.document.querySelector('.tooltip'), null);
    assert.equal(button.title, label);
  } finally { close(); }
});

test('dialogs open scrolled to the top', async () => {
  const {$, w, close} = await studio();
  try {
    const modal = $('#intro .modal');
    w.eval('openIntro()');
    modal.scrollTop = 200;
    $('#intro-close').click();
    w.eval('openIntro()');
    assert.equal(modal.scrollTop, 0);
  } finally { close(); }
});

test('Gallery Select all selects every shown image and toggles to Deselect all', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('route("gallery")');
    await settle(); await settle();
    assert.equal($('#g-select-all').hidden, true);
    $('#g-select-toggle').click();
    assert.equal($('#g-select-all').hidden, false);
    $('#g-select-all').click();
    const shown = w.eval('shownItems().length');
    assert.ok(shown > 0);
    assert.equal(w.eval('gallery.selected.size'), shown);
    assert.equal($('#g-select-all').textContent, 'Deselect all');
    $('#g-select-all').click();
    assert.equal(w.eval('gallery.selected.size'), 0);
  } finally { close(); }
});

test('Realistic texture is a slider from health: default 1.00, 0 = off, missing file disables it', async () => {
  const quality = {min: 0, max: 1.5, step: 0.05, default: 1, available: true};
  const withQuality = {...HEALTH, controls: {...HEALTH.controls, quality}};
  let {$, w, requests, close} = await studio({health: withQuality});
  try {
    assert.equal($('#quality-field').hidden, false);
    assert.equal($('#quality').value, '1');
    assert.equal($('#quality-value').value, '1.00');
    assert.deepEqual([...w.document.querySelectorAll('#quality-stops button')].map(b => b.textContent), ['Off', 'Light', 'Default', 'Strong']);
    assert.equal(w.document.querySelector('#quality-stops button.on').textContent, 'Default');
    $('#prompt').value = 'A tiny greenhouse'; $('#auto-enhance').checked = false;
    $('#quality').value = '0.6'; $('#quality').dispatchEvent(new w.Event('input'));
    assert.match($('#run-summary').textContent, /Texture 0\.60/);
    await w.eval('generate()');
    assert.equal(requests.find(r => r.url === '/api/images/jobs').payload.quality, 0.6);
    $('#quality-value').value = 'off'; $('#quality-value').dispatchEvent(new w.Event('change'));
    assert.equal($('#quality').value, '0');
    assert.equal($('#quality-value').value, 'Off');
    assert.ok($('#quality-field').classList.contains('is-off'));
    $('#quality-value').value = '9'; $('#quality-value').dispatchEvent(new w.Event('change'));
    assert.equal($('#quality').value, '1.5');
  } finally { close(); }
  ({$, w, requests, close} = await studio({health: {...HEALTH, controls: {...HEALTH.controls, quality: {...quality, available: false}}}}));
  try {
    assert.equal($('#quality').disabled, true);
    assert.equal($('#quality-missing').hidden, false);
    $('#prompt').value = 'A tiny greenhouse'; $('#auto-enhance').checked = false;
    await w.eval('generate()');
    assert.equal('quality' in requests.find(r => r.url === '/api/images/jobs').payload, false);
  } finally { close(); }
  ({$, close} = await studio());
  try { assert.equal($('#quality-field').hidden, true); } finally { close(); }
});

test('a click on the layer outside the floating details drawer closes it', async () => {
  const {$, w, close} = await studio();
  try {
    w.eval('route("gallery")');
    await settle(); await settle();
    w.eval('openDetails(shownItems()[0].id)');
    assert.equal($('#g-details').hidden, false);
    $('#g-details-scrim').click();
    assert.equal(w.eval('gallery.detail'), null);
  } finally { close(); }
});

test('a first health reply without capabilities does not stop the page', async () => {
  const {$, w, close} = await studio({health: {...HEALTH, ready: false, capabilities: []}});
  try {
    assert.equal($('#g-reveal').hidden, true);
    assert.equal(w.eval('state.capabilities'), null);
    assert.equal(w.eval('state.health.ready'), false);
    w.eval(`applyHealth(${JSON.stringify({...HEALTH, capabilities: [...HEALTH.capabilities, 'reveal_folder']})})`);
    assert.equal($('#g-reveal').hidden, false);
  } finally { close(); }
});
