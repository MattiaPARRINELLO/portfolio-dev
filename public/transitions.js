/* =========================================================
   Transitions entre pages (View Transitions cross-document)
   Ne garde le morph que pour les éléments visibles avant et
   après la navigation. Les noms désactivés ne le sont que
   pour la capture en cours, puis restaurés : sinon la page
   arrivée par transition gardait des noms à « none » et la
   navigation suivante ne morphait plus.
   ========================================================= */

(function initPageTransitions() {
  const STORE = 'vt-noms';
  const NAMED = '.bar, .set__name, .projet__name, .project__title';

  /* Overrides posés par ce script, avec leur valeur inline d'origine. */
  const overrides = new Map();

  const restore = () => {
    for (const [element, previous] of overrides) {
      if (previous) {
        element.style.setProperty('view-transition-name', previous);
      } else {
        element.style.removeProperty('view-transition-name');
      }
    }
    overrides.clear();
  };

  const disable = (element) => {
    if (overrides.has(element)) return;
    const previous = element.style.getPropertyValue('view-transition-name');
    overrides.set(element, previous);
    element.style.setProperty('view-transition-name', 'none');
  };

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
    /* Efface un override éventuellement laissé par la navigation précédente. */
    restore();
    if (!event.viewTransition) return;

    const kept = {};
    for (const element of document.querySelectorAll(NAMED)) {
      const name = nameOf(element);
      if (!name || name === 'none') continue;
      if (isVisible(element)) {
        kept[name] = true;
      } else {
        disable(element);
      }
    }

    try {
      sessionStorage.setItem(STORE, JSON.stringify(kept));
    } catch {
      /* stockage indisponible : le morph sera simplement désactivé */
    }
  });

  window.addEventListener('pagereveal', (event) => {
    restore();

    let kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      sessionStorage.removeItem(STORE);
    } catch {
      kept = null;
    }

    if (!event.viewTransition) return;

    for (const element of document.querySelectorAll(NAMED)) {
      const name = nameOf(element);
      if (!name || name === 'none') continue;
      if (!kept || !kept[name] || !isVisible(element)) {
        disable(element);
      }
    }

    const cleanup = () => restore();
    event.viewTransition.finished.catch(() => {}).finally(cleanup);
    /* Filet de sécurité : si la transition ne se termine jamais. */
    window.setTimeout(cleanup, 2000);
  });

  /* Retour depuis le cache arrière : repartir avec des styles propres. */
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) restore();
  });
})();
