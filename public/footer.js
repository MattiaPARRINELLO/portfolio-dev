/* =========================================================
   Pied de page cinématique
   Révélation au scroll (GSAP + ScrollTrigger) et retour en haut.
   Sans GSAP ou en mouvement réduit, le contenu reste visible.
   ========================================================= */

(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initReveal(wrapper) {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (!gsap || !ScrollTrigger || reduceMotion.matches) return;

    const giant = wrapper.querySelector('[data-footer-giant]');
    const heading = wrapper.querySelector('[data-footer-heading]');
    const lead = wrapper.querySelector('[data-footer-lead]');
    const links = wrapper.querySelector('[data-footer-links]');

    gsap.registerPlugin(ScrollTrigger);

    gsap.context(function () {
      if (giant) {
        gsap.fromTo(
          giant,
          { y: '10vh', scale: 0.8, opacity: 0 },
          {
            y: '0vh',
            scale: 1,
            opacity: 1,
            ease: 'power1.out',
            scrollTrigger: {
              trigger: wrapper,
              start: 'top 80%',
              end: 'bottom bottom',
              scrub: 1,
            },
          }
        );
      }

      const items = [heading, lead, links].filter(Boolean);
      if (items.length) {
        gsap.fromTo(
          items,
          { y: 50, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.15,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: wrapper,
              start: 'top 40%',
              end: 'bottom bottom',
              scrub: 1,
            },
          }
        );
      }
    }, wrapper);
  }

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
    document.querySelectorAll('[data-footer]').forEach(function (wrapper) {
      initReveal(wrapper);
      initBackToTop(wrapper);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
