/* =========================================================
   Curseur personnalisé
   Un point qui suit la souris et se change en barre de texte,
   en cadre sur les liens, ou en pastille sur les médias.
   ========================================================= */

(function initCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const PAD_X = 8;
  const PAD_Y = 6;
  const SIZES = { repos: [14, 14], voir: [96, 96] };
  const TEXT_ZONES = 'p, li, dd, dt, h1, h2, h3, figcaption';
  const root = document.documentElement;

  const cursor = document.createElement('div');
  cursor.className = 'curseur';
  cursor.setAttribute('aria-hidden', 'true');

  const shape = document.createElement('span');
  shape.className = 'curseur__forme';

  const label = document.createElement('span');
  label.className = 'curseur__texte';

  cursor.append(shape, label);
  document.body.append(cursor);

  let pointerX = 0;
  let pointerY = 0;
  let currentX = 0;
  let currentY = 0;
  let active = false;
  let frame = 0;
  let target = null;
  let range = null;
  let textHeight = 26;
  let mode = 'repos';
  let lastKey;

  const pulse = (x, y) => {
    const ring = document.createElement('span');
    ring.className = 'curseur__onde';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    ring.addEventListener('animationend', () => ring.remove(), { once: true });
    document.body.append(ring);
  };

  const detect = (element) => {
    const see = element?.closest('[data-curseur="voir"]') ?? null;
    const clickable = see ?? element?.closest('a, button') ?? null;
    const textZone = clickable ? null : element?.closest(TEXT_ZONES) ?? null;
    const key = see ?? clickable ?? textZone ?? null;

    if (key === lastKey) return;
    lastKey = key;

    let next = 'repos';
    if (see) {
      next = 'voir';
    } else if (clickable) {
      const rect = clickable.getBoundingClientRect();
      next = rect.width > window.innerWidth * 0.7 || rect.height > 260 ? 'repos' : 'cadre';
    } else if (textZone) {
      next = 'texte';
      const size = Number.parseFloat(getComputedStyle(textZone).fontSize) || 16;
      textHeight = Math.max(18, Math.min(40, Math.round(size * 1.15)));
    }

    range = null;
    if (next === 'cadre' && clickable) {
      const textRange = document.createRange();
      textRange.selectNodeContents(clickable);
      const rect = textRange.getBoundingClientRect();
      range = rect.width > 0 && rect.height > 0 ? textRange : null;
    }

    target = next === 'cadre' || next === 'voir' ? clickable : null;
    mode = next;
    cursor.dataset.mode = mode;

    if (mode === 'voir') {
      label.textContent = see instanceof HTMLElement ? see.dataset.curseurTexte ?? 'Voir' : 'Voir';
    } else {
      label.textContent = '';
    }
  };

  const render = () => {
    frame = 0;
    let x = pointerX;
    let y = pointerY;
    let width;
    let height;

    if (mode === 'cadre' && (range || target)) {
      const rect = range ? range.getBoundingClientRect() : target.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
      width = rect.width + PAD_X * 2;
      height = rect.height + PAD_Y * 2;
    } else if (mode === 'texte') {
      width = 3;
      height = textHeight;
    } else {
      [width, height] = SIZES[mode] ?? SIZES.repos;
    }

    currentX += (x - currentX) * 0.3;
    currentY += (y - currentY) * 0.3;
    cursor.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
    shape.style.width = `${width.toFixed(0)}px`;
    shape.style.height = `${height.toFixed(0)}px`;

    // Une fois le point arrivé à destination, plus rien à recalculer.
    if (Math.abs(x - currentX) > 0.15 || Math.abs(y - currentY) > 0.15) {
      frame = requestAnimationFrame(render);
    }
  };

  const request = () => {
    if (!active || frame) return;
    frame = requestAnimationFrame(render);
  };

  const hide = () => {
    active = false;
    delete cursor.dataset.visible;
    cancelAnimationFrame(frame);
    frame = 0;
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse') return;
      pointerX = event.clientX;
      pointerY = event.clientY;

      if (!active) {
        active = true;
        currentX = pointerX;
        currentY = pointerY;
        root.classList.add('curseur-actif');
        cursor.dataset.visible = 'oui';
      }

      detect(event.target instanceof Element ? event.target : null);
      request();
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      if (!active) return;
      detect(document.elementFromPoint(pointerX, pointerY));
      request();
    },
    { passive: true }
  );

  window.addEventListener(
    'resize',
    () => {
      lastKey = undefined;
      if (!active) return;
      detect(document.elementFromPoint(pointerX, pointerY));
      request();
    },
    { passive: true }
  );

  window.addEventListener('pointerdown', (event) => {
    if (!active) return;
    if (typeof event.clientX === 'number') {
      pointerX = event.clientX;
      pointerY = event.clientY;
    }
    cursor.dataset.appui = 'oui';
    if (mode === 'cadre' || mode === 'voir') pulse(pointerX, pointerY);
  });

  window.addEventListener('pointerup', () => {
    delete cursor.dataset.appui;
  });

  root.addEventListener('mouseleave', hide);
  window.addEventListener('blur', hide);
})();
