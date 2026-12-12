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
  let dispose = () => {};
  function selectFilm() {
    dispose();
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

  video.addEventListener('ended', () => {
    showingSeason = !showingSeason;
    if (showingSeason) video.removeAttribute('poster');
    else video.setAttribute('poster', intro.poster);
    video.setAttribute('aria-label', showingSeason ? season.label : intro.label);
    selectFilm();
    start();
  });

  video.controls = false;
  controls.hidden = false;
  sync();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    selectFilm();
    start();
  }
})();
