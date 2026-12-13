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
  const captions = controls.querySelector('.studio-player-cc');
  const track = video.querySelector('track');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let captionsOn = track.track.mode === 'showing';
  let attempt = 0;
  let wantsPlay = !motion.matches;
  let visible = false;
  let selected = false;
  let startMode = 'auto';

  function syncCaptions() {
    track.track.mode = captionsOn ? 'showing' : 'disabled';
    captions.setAttribute('aria-pressed', String(captionsOn));
  }
  captions.addEventListener('click', () => {
    captionsOn = !captionsOn;
    syncCaptions();
  });
  video.addEventListener('loadedmetadata', syncCaptions);
  syncCaptions();

  function sync() {
    play.textContent = video.paused ? 'Смотреть' : 'Пауза';
    play.setAttribute('aria-label', video.paused ? 'Смотреть проморолик' : 'Пауза в проморолике');
    sound.textContent = video.muted ? 'Включить звук' : 'Выключить звук';
  }

  // Visibility may suspend playback, but only a user action clears a manual pause.
  function reconcile() {
    if (!wantsPlay || !visible || document.hidden) {
      ++attempt;
      video.pause();
      sync();
    } else if (video.paused) {
      if (!selected) selectFilm();
      start();
    }
  }

  async function start() {
    if (!wantsPlay || !visible || document.hidden) return;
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
    wantsPlay = video.paused;
    if (wantsPlay) startMode = 'manual';
    reconcile();
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    if (!video.muted) video.dispatchEvent(new CustomEvent('pp:promo-sound', {bubbles:true}));
    sync();
  });
  ['play', 'pause', 'volumechange', 'error'].forEach(event => video.addEventListener(event, sync));
  let dispose = () => {};
  function selectFilm() {
    dispose();
    selected = true;
    video.dataset.promo = showingSeason ? 'season3' : 'intro';
    const mobile = !showingSeason && matchMedia('(max-width:760px)').matches;
    const name = showingSeason ? 'promo-season3' : mobile ? 'promo-mobile' : 'promo';
    const base = 'assets/video/stream/' + name + '/';
    const original = showingSeason ? season.src : video.querySelector(mobile ? 'source[media]' : 'source:not([media])').src;
    const codec = mobile ? '4d401e' : '64001f';
    const mime = 'video/mp4; codecs="avc1.' + codec + ', mp4a.40.2"';
    const controller = new AbortController();
    const { signal } = controller;
    let url;
    dispose = () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
    function fallback() {
      if (signal.aborted) return;
      const resume = !video.paused || video.error;
      const at = video.currentTime;
      dispose();
      video.src = original;
      if (at) video.currentTime = at;
      if (resume) start();
    }
    const manifest = base + 'index.m3u8';
    video.addEventListener('error', fallback, { signal });
    if (video.canPlayType('application/vnd.apple.mpegurl') && !window.chrome) {
      video.src = manifest;
    } else if (window.MediaSource && MediaSource.isTypeSupported(mime)) {
      const ms = new MediaSource();
      ms.addEventListener('sourceopen', async () => {
        try {
          const buffer = ms.addSourceBuffer(mime);
          async function get(file) {
            const response = await fetch(file, { signal });
            if (!response.ok) throw Error(file);
            return response;
          }
          // Static VOD playlists contain one init segment and numbered fMP4 chunks.
          const [list, init, first] = await Promise.all([
            get(manifest).then(r => r.text()), get(base + 'init.mp4').then(r => r.arrayBuffer()),
            get(base + 'index0.m4s').then(r => r.arrayBuffer())
          ]);
          const files = list.split(/\r?\n/).filter(s => /^index\d+\.m4s$/.test(s));
          if (!files.length) throw Error(manifest);
          let i = 0, pending = false;
          async function pump() {
            if (signal.aborted || pending || buffer.updating || ms.readyState !== 'open') return;
            try {
              if (i === files.length) { ms.endOfStream(); return; }
              const ranges = buffer.buffered;
              if (i && (video.paused || (ranges.length && ranges.end(ranges.length-1) - video.currentTime > 4))) return;
              pending = true;
              const data = i ? await (await get(base + files[i])).arrayBuffer() : first;
              if (!signal.aborted) { buffer.appendBuffer(data); i++; }
            } catch { fallback(); }
            finally { pending = false; }
          }
          buffer.addEventListener('updateend', pump, { signal });
          buffer.addEventListener('error', fallback, { signal });
          video.addEventListener('timeupdate', pump, { signal });
          video.addEventListener('play', pump, { signal });
          buffer.appendBuffer(init);
        } catch { fallback(); }
      }, { once: true, signal });
      url = URL.createObjectURL(ms);
      video.src = url;
    } else {
      dispose();
      video.src = original;
    }
  }

  let lastPlayed;
  video.addEventListener('playing', () => {
    if (lastPlayed === video.dataset.promo) return;
    video.dispatchEvent(new CustomEvent('pp:promo-start', {
      bubbles: true, detail: { mode: startMode, changed: Boolean(lastPlayed) }
    }));
    lastPlayed = video.dataset.promo;
  });

  video.addEventListener('ended', () => {
    showingSeason = !showingSeason;
    if (showingSeason) video.removeAttribute('poster');
    else video.setAttribute('poster', intro.poster);
    video.setAttribute('aria-label', showingSeason ? season.label : intro.label);
    track.src = showingSeason ? 'assets/video/promo-season3.ru.vtt' : 'assets/video/promo.ru.vtt';
    syncCaptions();
    selected = false;
    startMode = 'auto';
    if (motion.matches) wantsPlay = false;
    reconcile();
  });

  video.controls = false;
  controls.hidden = false;
  sync();
  document.addEventListener('visibilitychange', reconcile);
  motion.addEventListener('change', event => {
    if (event.matches) {
      wantsPlay = false;
      reconcile();
    }
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      reconcile();
    }, { threshold: [0, 0.01] }).observe(video);
  } else {
    visible = true;
    reconcile();
  }
})();
