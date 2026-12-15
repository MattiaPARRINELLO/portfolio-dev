/* =========================================================
   Pied de page cinématique
   Révélation au scroll (GSAP + ScrollTrigger), pilules
   magnétiques au survol, retour en haut.
   Sans GSAP ou en mouvement réduit, le contenu reste visible.
   ========================================================= */

(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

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

  function initMagnetic(wrapper) {
    const gsap = window.gsap;
    if (!gsap || reduceMotion.matches || !finePointer.matches) return;

    const buttons = wrapper.querySelectorAll('[data-magnetic]');
    buttons.forEach(function (element) {
      const handleMove = function (event) {
        const rect = element.getBoundingClientRect();
        const halfWidth = rect.width / 2;
        const halfHeight = rect.height / 2;
        const x = event.clientX - rect.left - halfWidth;
        const y = event.clientY - rect.top - halfHeight;

        gsap.to(element, {
          x: x * 0.35,
          y: y * 0.35,
          rotationX: -y * 0.12,
          rotationY: x * 0.12,
          scale: 1.05,
          ease: 'power2.out',
          duration: 0.4,
          overwrite: 'auto',
        });
      };

      const handleLeave = function () {
        gsap.to(element, {
          x: 0,
          y: 0,
          rotationX: 0,
          rotationY: 0,
          scale: 1,
          ease: 'elastic.out(1, 0.3)',
          duration: 1.2,
          overwrite: 'auto',
        });
      };

      element.addEventListener('mousemove', handleMove);
      element.addEventListener('mouseleave', handleLeave);
    });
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
      initMagnetic(wrapper);
      initBackToTop(wrapper);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
