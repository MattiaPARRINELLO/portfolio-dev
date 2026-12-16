/* =========================================================
   CheckMate : le récit suit le scroll, les boutons de la
   confirmation sont jouables et la signature s'anime.
   ========================================================= */

(function initCheckmate() {
  const story = document.querySelector('[data-cm-story]');
  if (!story) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const note = story.querySelector('[data-cm-note]');
  const noteDefaut = note ? note.textContent.trim() : '';
  const motion = story.querySelector('.cm-sign-motion');
  let etape = 0;
  let traceur = 0;

  const effacerChoix = () => {
    delete story.dataset.choix;
    if (note) note.textContent = noteDefaut;
  };

  const suivre = (progress) => {
    const suivante = progress < 0.33 ? 1 : progress < 0.67 ? 2 : 3;
    if (suivante === etape) return;

    etape = suivante;
    story.dataset.etape = String(suivante);
    effacerChoix();
    window.clearTimeout(traceur);

    if (suivante === 3 && motion && !reduce.matches) {
      traceur = window.setTimeout(() => {
        if (typeof motion.beginElement === 'function') motion.beginElement();
      }, 250);
    }
  };

  story.addEventListener('click', (event) => {
    const bouton =
      event.target instanceof Element ? event.target.closest('[data-cm-action]') : null;
    if (!bouton) return;

    const action = bouton.dataset.cmAction;

    if (action === 'present') {
      effacerChoix();
      if (reduce.matches) {
        story.querySelector('[data-cm-view="3"]')?.scrollIntoView({ block: 'center' });
        return;
      }

      const rect = story.getBoundingClientRect();
      const voyage = story.offsetHeight - window.innerHeight;
      window.scrollTo({
        top: window.scrollY + rect.top + voyage * 0.74,
        behavior: 'smooth',
      });
      if (bouton instanceof HTMLElement) bouton.blur();
      return;
    }

    if (!note) return;
    story.dataset.choix = action;
    note.textContent =
      action === 'absent'
        ? 'Créneau ignoré. Aucune signature envoyée.'
        : 'Chrome s’ouvrirait sur CESAR pour signer à la main.';
  });

  if (reduce.matches) return;

  const { ScrollTrigger } = window;
  if (!ScrollTrigger) return;

  ScrollTrigger.create({
    trigger: story,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => suivre(self.progress),
    onRefresh: (self) => suivre(self.progress),
  });
})();
