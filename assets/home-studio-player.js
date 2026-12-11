(() => {
  const film = document.querySelector('.studio-film');
  if (!film) return;
  const video = film.querySelector('video');
  const controls = film.querySelector('.studio-player-controls');
  const play = controls.querySelector('.studio-player-play');
  const sound = controls.querySelector('.studio-player-sound');
  const intro = { label: video.getAttribute('aria-label'), poster: video.getAttribute('poster') };
  const season = { label: 'Промо третьего сезона «Больше науки»', src: video.dataset.next };
  let showingSeason = false;
  let attempt = 0;

  function sync() {
    play.textContent = video.paused ? 'Смотреть' : 'Пауза';
    sound.textContent = video.muted ? 'Включить звук' : 'Выключить звук';
  }

  async function start() {
    const current = ++attempt;
    try {
      await video.play();
    } catch (error) {
      // Browsers may require a visitor gesture before permitting audio.
      if (current === attempt && error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true;
        await video.play().catch(() => {});
      }
    } finally {
      if (current === attempt) sync();
    }
  }

  play.addEventListener('click', () => {
    if (video.paused) start();
    else {
      ++attempt;
      video.pause();
    }
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    sync();
  });
  ['play', 'pause', 'volumechange', 'error'].forEach(event => video.addEventListener(event, sync));
  video.addEventListener('ended', () => {
    showingSeason = !showingSeason;
    if (showingSeason) {
      video.removeAttribute('poster');
      video.src = season.src;
    } else {
      video.setAttribute('poster', intro.poster);
      video.removeAttribute('src');
    }
    video.setAttribute('aria-label', showingSeason ? season.label : intro.label);
    video.load();
    start();
  });

  video.controls = false;
  controls.hidden = false;
  sync();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
})();
