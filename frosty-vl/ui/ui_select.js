/* Themed select: native <select> popups can't be styled, so each select gets a button + listbox menu
 * in the app's style. The native select stays in the DOM as the source of truth: its value, options and
 * `change` events keep working, so existing code doesn't change. */
(() => {
  const SYNC = Symbol('sync');
  let open = null; // {select, trigger, menu}
  // <option data-icon="brush"> shows #ic-brush from the page's sprite; <optgroup label> becomes a group heading.
  const svgIcon = name => {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
    svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true'); use.setAttribute('href', '#ic-' + name); svg.append(use);
    return svg;
  };
  const content = (node, option) => {
    const text = document.createElement('span'); text.textContent = option?.textContent ?? '';
    node.replaceChildren(...(option?.dataset.icon ? [svgIcon(option.dataset.icon)] : []), text);
  };

  function close(refocus = false) {
    if (!open) return;
    const {trigger, menu} = open;
    open = null;
    menu.remove();
    trigger.setAttribute('aria-expanded', 'false');
    if (refocus) trigger.focus();
  }

  function choose(select, index) {
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    if (changed) select.dispatchEvent(new Event('change', {bubbles: true}));
    close(true);
  }

  function openMenu(select, trigger) {
    close();
    const menu = document.createElement('div');
    menu.className = 'select-menu';
    menu.setAttribute('role', 'listbox');
    let group = null;
    [...select.options].forEach((option, index) => {
      const parent = option.parentElement;
      if (parent.tagName === 'OPTGROUP' && parent !== group) {
        group = parent;
        const head = document.createElement('div');
        head.className = 'select-group'; head.setAttribute('role', 'presentation'); head.textContent = parent.label;
        menu.append(head);
      }
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'select-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(index === select.selectedIndex));
      item.disabled = option.disabled;
      content(item, option);
      item.onclick = () => choose(select, index);
      menu.append(item);
    });
    document.body.append(menu);
    // Fixed position so scrolling panels never clip it; flips up when there's no room below.
    const r = trigger.getBoundingClientRect(), h = menu.offsetHeight, below = innerHeight - r.bottom - 8;
    menu.style.minWidth = r.width + 'px';
    menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 8) + 'px';
    menu.style.top = (below < h && r.top > below ? r.top - h - 4 : r.bottom + 4) + 'px';
    trigger.setAttribute('aria-expanded', 'true');
    open = {select, trigger, menu};
    (menu.querySelector('[aria-selected=true]') || menu.querySelector('button:not(:disabled)'))?.focus();
  }

  function enhance(select) {
    if (select[SYNC]) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    select.before(trigger);
    select.classList.add('select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    const sync = () => {
      content(trigger, select.options[select.selectedIndex]);
      trigger.disabled = select.disabled;
      trigger.hidden = select.hidden;
      if (select.title) trigger.title = select.title;
    };
    select[SYNC] = sync;
    // Programmatic `select.value = …` fires no event, so wrap the setters for this element.
    for (const key of ['value', 'selectedIndex']) {
      const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, key);
      Object.defineProperty(select, key, {configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); sync(); }});
    }
    new MutationObserver(sync).observe(select, {childList: true, subtree: true, characterData: true, attributes: true});
    select.addEventListener('change', sync);
    sync();

    trigger.onclick = () => (open?.select === select ? close() : openMenu(select, trigger));
    trigger.onkeydown = event => {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); openMenu(select, trigger); }
    };
  }

  document.addEventListener('keydown', event => {
    if (!open || !open.menu.contains(document.activeElement)) return;
    const items = [...open.menu.querySelectorAll('button:not(:disabled)')], i = items.indexOf(document.activeElement);
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); items[Math.min(items.length - 1, i + 1)]?.focus(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); items[Math.max(0, i - 1)]?.focus(); }
    else if (event.key === 'Home') { event.preventDefault(); items[0]?.focus(); }
    else if (event.key === 'End') { event.preventDefault(); items.at(-1)?.focus(); }
    else if (event.key === 'Tab') close();
  }, true);
  document.addEventListener('pointerdown', event => {
    if (open && !open.menu.contains(event.target) && !open.trigger.contains(event.target)) close();
  });
  addEventListener('resize', () => close());
  document.addEventListener('scroll', event => { if (open && !open.menu.contains(event.target)) close(); }, true);

  window.enhanceSelects = (root = document) => root.querySelectorAll('select').forEach(enhance);
  window.syncSelect = select => select[SYNC]?.();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.enhanceSelects());
  else window.enhanceSelects();
})();
