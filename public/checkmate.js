/* =========================================================
   CheckMate : les trois temps du récit suivent le scroll
   ========================================================= */

(function initCheckmate() {
  const story = document.querySelector('[data-cm-story]');
  if (!story || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const { ScrollTrigger } = window;
  if (!ScrollTrigger) return;

  let etape = 0;

  const suivre = (progress) => {
    const suivante = progress < 0.33 ? 1 : progress < 0.67 ? 2 : 3;
    if (suivante === etape) return;
    etape = suivante;
    story.dataset.etape = String(suivante);
  };

  ScrollTrigger.create({
    trigger: story,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => suivre(self.progress),
    onRefresh: (self) => suivre(self.progress),
  });
})();
