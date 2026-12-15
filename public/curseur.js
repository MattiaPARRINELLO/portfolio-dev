/* =========================================================
   Curseur personnalisé
   Un point qui suit la souris et se change en barre de texte,
   en cadre sur les liens, ou en pastille sur les médias.
   ========================================================= */

(function initCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const PAD = 4;
  const SIZES = { repos: [14, 14], texte: [3, 26], voir: [96, 96] };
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
  let mode = 'repos';

  const detect = (element) => {
    const see = element?.closest('[data-curseur="voir"]') ?? null;
    const clickable = see ?? element?.closest('a, button') ?? null;
    let next = 'repos';

    if (see) {
      next = 'voir';
    } else if (clickable) {
      const rect = clickable.getBoundingClientRect();
      next = rect.width > window.innerWidth * 0.7 || rect.height > 260 ? 'repos' : 'cadre';
    } else if (element?.closest('p, li, dd, dt, h1, h2, h3, figcaption')) {
      next = 'texte';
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
    let x = pointerX;
    let y = pointerY;
    let width;
    let height;

    if (mode === 'cadre' && (range || target)) {
      const rect = range ? range.getBoundingClientRect() : target.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      x = centerX + (pointerX - centerX) * 0.08;
      y = centerY + (pointerY - centerY) * 0.08;
      width = rect.width + PAD * 2;
      height = rect.height + PAD * 2;
    } else {
      [width, height] = SIZES[mode] ?? SIZES.repos;
    }

    currentX += (x - currentX) * 0.24;
    currentY += (y - currentY) * 0.24;
    cursor.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
    shape.style.width = `${width.toFixed(0)}px`;
    shape.style.height = `${height.toFixed(0)}px`;
    frame = requestAnimationFrame(render);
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
        frame = requestAnimationFrame(render);
      }

      detect(event.target instanceof Element ? event.target : null);
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      if (active) detect(document.elementFromPoint(pointerX, pointerY));
    },
    { passive: true }
  );

  window.addEventListener('pointerdown', () => {
    cursor.dataset.appui = 'oui';
  });

  window.addEventListener('pointerup', () => {
    delete cursor.dataset.appui;
  });

  root.addEventListener('mouseleave', () => {
    active = false;
    delete cursor.dataset.visible;
    cancelAnimationFrame(frame);
    frame = 0;
  });
})();
