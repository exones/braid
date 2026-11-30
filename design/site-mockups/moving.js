// Mockup of the loops (the site uses plain CSS animations): each .moving block steps through its frames, with dots and
// Pause. ?still, reduced motion and print pin the frame named by data-still; without script all frames show.
window.mountMoving = () => {
  const still = new URLSearchParams(location.search).has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const box of document.querySelectorAll('.moving')) {
    const frames = [...box.querySelector('.frames').children];
    const times = box.dataset.times.split(',').map(Number);
    const controls = document.createElement('div');
    controls.className = 'controls';
    controls.innerHTML = `<div class="dots" aria-hidden="true">${frames.map(() => '<span></span>').join('')}</div><button class="pause" type="button">Pause</button>`;
    box.append(controls);
    box.classList.add('stacked');
    const dots = [...controls.firstElementChild.children];
    const button = controls.lastElementChild;
    let now = still ? Number(box.dataset.still) : 0;
    let timer;
    const show = () => {
      frames.forEach((f, i) => f.classList.toggle('on', i === now));
      dots.forEach((d, i) => d.classList.toggle('on', i === now));
    };
    const run = () => {
      timer = setTimeout(() => { now = (now + 1) % frames.length; show(); run(); }, times[now] * 1000);
    };
    show();
    if (still) continue;
    button.addEventListener('click', () => {
      if (timer) { clearTimeout(timer); timer = undefined; button.textContent = 'Play'; } else { button.textContent = 'Pause'; run(); }
    });
    run();
  }
};
