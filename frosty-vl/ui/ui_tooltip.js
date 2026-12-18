/* Themed tooltips: replaces the browser's native title popup on every page that loads this file.
   Any element with a title gets a .tooltip on hover (after a short delay) or keyboard focus.
   The title is moved to data-tip while hovered so the native popup never appears; scripts
   can keep setting .title as usual, and it is read again on the next hover. */
(() => {
  const DELAY = 350;
  let tip = null, target = null, timer = 0;
  // A script may set .title again while the element is hovered: take it over and update the bubble.
  const watcher = new MutationObserver(() => { if (target?.hasAttribute('title')) { claim(target); if (tip) fill(tip, target.dataset.tip); } });

  // "Headline\nDetail": the first line reads as the point, the rest as a muted note.
  const fill = (tip, text) => {
    const [head, ...rest] = text.split('\n');
    tip.textContent = head;
    if (rest.length) tip.append(Object.assign(document.createElement('span'), {className: 'tooltip-note', textContent: rest.join('\n')}));
  };
  const source = node => node?.closest?.('[title]:not(svg *), [data-tip]');
  // Take the text out of title (so the native popup stays away) but keep the accessible name.
  const claim = node => {
    if (node.hasAttribute('title')) {
      const text = node.getAttribute('title');
      node.removeAttribute('title');
      if (text) node.dataset.tip = text; else delete node.dataset.tip;
      if (text && !node.hasAttribute('aria-label') && !node.textContent.trim()) node.setAttribute('aria-label', text);
    }
    return node.dataset.tip || '';
  };
  const hide = () => {
    clearTimeout(timer);
    watcher.disconnect();
    if (target?.dataset.tip && !target.hasAttribute('title')) target.setAttribute('title', target.dataset.tip);
    target = null;
    tip?.remove(); tip = null;
  };
  const show = node => {
    const text = node.dataset.tip;
    if (!text || !node.isConnected) return;
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    fill(tip, text);
    document.body.append(tip);
    // Below the element by default, above when there's no room; kept inside the window.
    const r = node.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 6;
    const below = r.bottom + gap + h <= innerHeight - 4;
    tip.style.left = Math.max(4, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 4)) + 'px';
    tip.style.top = (below ? r.bottom + gap : r.top - gap - h) + 'px';
    tip.dataset.side = below ? 'bottom' : 'top';
  };
  const arm = (node, delay) => {
    if (node === target) return;
    hide();
    if (!claim(node)) return;
    target = node;
    watcher.observe(node, {attributes: true, attributeFilter: ['title']});
    timer = setTimeout(() => show(node), delay);
  };

  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const node = source(event.target);
    if (node) arm(node, DELAY); else if (target) hide();
  });
  document.addEventListener('pointerout', event => {
    if (target && !target.contains(event.relatedTarget)) hide();
  });
  document.addEventListener('focusin', event => {
    const node = source(event.target);
    if (node === event.target && event.target.matches(':focus-visible')) arm(node, 0);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);
})();
