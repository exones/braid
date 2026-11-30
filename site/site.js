// The page's only script: the header's theme switch, playing the recording, and starting each moving crop
// when it scrolls into view.
// The page is whole without it.
(() => {
  const KEY = 'braid-theme';
  const root = document.documentElement;
  // "system" removes the override, so the page follows the system setting.
  const apply = (choice) => {
    if (choice === 'light' || choice === 'dark') root.dataset.theme = choice;
    else delete root.dataset.theme;
  };
  // Storage can be blocked, so every use of it may throw.
  let saved = 'system';
  try { saved = localStorage.getItem(KEY); } catch {}
  if (saved !== 'light' && saved !== 'dark') saved = 'system';
  apply(saved);

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.querySelector('.theme');
    const press = (choice) => {
      for (const button of box.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.choice === choice));
    };
    press(saved);
    box.hidden = false;
    box.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { choice } = button.dataset;
      apply(choice);
      press(choice);
      try { localStorage.setItem(KEY, choice); } catch {}
    });

    if (!('IntersectionObserver' in window)) return;

    // The recording plays while it is in view, unless motion is reduced: then its poster and own controls stay.
    const video = document.querySelector('video');
    if (video && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const toggle = document.querySelector('.play-pause');
      const label = () => { toggle.textContent = video.paused ? 'Play' : 'Pause'; };
      let stopped = false;
      // A browser may refuse to start it; the player's own controls come back then.
      const play = () => video.play().catch((error) => {
        if (error.name !== 'NotAllowedError') return;
        video.controls = true;
        toggle.hidden = true;
      });
      video.controls = false;
      toggle.hidden = false;
      video.addEventListener('play', label);
      video.addEventListener('pause', label);
      toggle.addEventListener('click', () => {
        stopped = !video.paused;
        if (stopped) video.pause();
        else play();
      });
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!stopped) play();
      }, { threshold: 0.4 }).observe(video);
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove('waiting');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.4 });
    for (const crop of document.querySelectorAll('.moving')) {
      crop.classList.add('waiting');
      observer.observe(crop);
    }
  });
})();
