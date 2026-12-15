/* =========================================================
   Pied de page cinématique
   Retour en haut, avec ou sans mouvement selon la préférence.
   La révélation du pied reste en CSS (clip-path sur desktop).
   ========================================================= */

(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initBackToTop(wrapper) {
    const button = wrapper.querySelector('[data-footer-top]');
    if (!button) return;

    button.addEventListener('click', function () {
      button.blur();
      window.scrollTo({
        top: 0,
        behavior: reduceMotion.matches ? 'auto' : 'smooth',
      });
    });
  }

  function init() {
    document.querySelectorAll('[data-footer]').forEach(initBackToTop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
