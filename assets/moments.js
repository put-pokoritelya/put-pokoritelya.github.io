(() => {
  const players = document.querySelectorAll('.ep-hero .yt');
  document.querySelectorAll('.moments').forEach((panel, index) => {
    const box = players[index];
    const form = panel.querySelector('form');
    const input = form.querySelector('input');
    const marks = [...panel.querySelectorAll('[data-time]')];
    if (!box || !marks.length) return;
    const play = seconds => {
      const url = new URL(marks[0].href);
      url.searchParams.set('t', seconds);
      const frame = document.createElement('iframe');
      frame.title = box.dataset.title || 'Выпуск на RUTUBE';
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      frame.src = url.href;
      box.querySelector('iframe')?.remove();
      box.append(frame);
      box.querySelector('button').hidden = true;
      marks.forEach(a => {
        if (+a.dataset.time === seconds) a.setAttribute('aria-current', 'time');
        else a.removeAttribute('aria-current');
      });
      box.dispatchEvent(new CustomEvent('pp:episode-player-open', {bubbles:true, detail:{provider:'rutube'}}));
      frame.focus({preventScroll:true});
      const rect = box.getBoundingClientRect();
      if (rect.top < 78 || rect.bottom > innerHeight) {
        box.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
    };
    marks.forEach(a => a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      play(+a.dataset.time);
    }));
    form.hidden = false;
    input.addEventListener('input', () => input.setCustomValidity(''));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const m = input.value.trim().match(/^(\d{1,3}):?([0-5]\d)$/);
      const t = m && Number(m[1])*60 + Number(m[2]);
      if (!m || t >= Number(panel.dataset.length)) {
        input.setCustomValidity('Введите время в пределах выпуска, например 12:30 или 1230.');
        input.reportValidity();
        return;
      }
      input.value = m[1]+':'+m[2];
      play(t);
    });
  });
})();
