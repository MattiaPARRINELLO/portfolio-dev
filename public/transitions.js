/* =========================================================
   Transitions entre pages
   Ne garde le morph que pour les éléments visibles avant et
   après la navigation, pour éviter les sauts hors écran.
   ========================================================= */

(function initPageTransitions() {
  const STORE = 'vt-noms';
  const NAMED = '.bar, .set__name, .projet__name, .project__title';

  const isVisible = (element) => {
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth
    );
  };

  const nameOf = (element) => getComputedStyle(element).viewTransitionName;

  window.addEventListener('pageswap', (event) => {
    if (!event.viewTransition) return;
    const kept = {};

    for (const element of document.querySelectorAll(NAMED)) {
      const name = nameOf(element);
      if (!name || name === 'none') continue;
      if (isVisible(element)) {
        kept[name] = true;
      } else {
        element.style.viewTransitionName = 'none';
      }
    }

    try {
      sessionStorage.setItem(STORE, JSON.stringify(kept));
    } catch {
      /* stockage indisponible : le morph sera simplement désactivé */
    }
  });

  window.addEventListener('pagereveal', (event) => {
    let kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      sessionStorage.removeItem(STORE);
    } catch {
      kept = null;
    }

    const elements = [...document.querySelectorAll(NAMED)];
    for (const element of elements) {
      element.style.viewTransitionName = '';
    }

    if (!event.viewTransition) return;

    for (const element of elements) {
      const name = nameOf(element);
      if (!name || name === 'none') continue;
      if (!kept || !kept[name] || !isVisible(element)) {
        element.style.viewTransitionName = 'none';
      }
    }
  });
})();
