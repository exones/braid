// The header's light/dark switch (mockup). "system" removes the override. Loaded in <head>, so a
// remembered choice applies before the first paint.
(() => {
  const KEY = 'braid-theme';
  const root = document.documentElement;
  const svg = (d) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CHOICES = [
    ['system', 'Follow the system', svg('<rect x="2" y="3" width="12" height="8" rx="1.5"/><path d="M6 14h4M8 11v3"/>')],
    ['light', 'Light', svg('<circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5 13 13M13 3l-1.5 1.5M4.5 11.5 3 13"/>')],
    ['dark', 'Dark', svg('<path d="M13.5 9.5A6 6 0 0 1 6.5 2.5 6 6 0 1 0 13.5 9.5z"/>')],
  ];
  let saved = 'system';
  try { saved = localStorage.getItem(KEY) || 'system'; } catch {}
  const apply = (choice) => { if (choice === 'light' || choice === 'dark') root.dataset.theme = choice; else delete root.dataset.theme; };
  apply(saved);

  window.themeButtons = (pressed, tag = 'button') => CHOICES.map(([id, label, icon]) =>
    `<${tag} ${tag === 'button' ? 'type="button"' : ''} data-choice="${id}" aria-label="${label}" title="${label}" aria-pressed="${id === pressed}">${icon}</${tag}>`).join('');

  window.mountTheme = () => {
    const box = document.querySelector('.theme');
    box.innerHTML = window.themeButtons(saved);
    box.hidden = false;
    box.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const choice = button.dataset.choice;
      apply(choice);
      try { localStorage.setItem(KEY, choice); } catch {}
      for (const b of box.children) b.setAttribute('aria-pressed', String(b === button));
    });
  };
})();
