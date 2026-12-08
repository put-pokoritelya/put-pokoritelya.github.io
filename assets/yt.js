/* Плеер выпуска грузится только по клику.
   До клика на странице лежит обычная картинка, а не тяжёлый плеер.
   Основной плеер — VK Video (data-vk="oid_id"); data-yt оставлен как запасной. */
(function () {
  document.querySelectorAll('.yt[data-vk], .yt[data-yt], .yt[data-rutube]').forEach(function (box) {
    box.addEventListener('click', function () {
      if (box.querySelector('iframe')) return;
      var f = document.createElement('iframe');
      var provider;
      if (box.dataset.rutube) {
        provider = 'rutube';
        f.src = 'https://rutube.ru/play/embed/' + box.dataset.rutube + '?autoplay=true';
        f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      } else if (box.dataset.vk) {
        provider = 'vk';
        var p = box.dataset.vk.split('_');
        var host = box.dataset.vkHash ? 'https://vk.ru' : 'https://vkvideo.ru';
        f.src = host + '/video_ext.php?oid=' + p[0] + '&id=' + p[1] +
          (box.dataset.vkHash ? '&hash=' + encodeURIComponent(box.dataset.vkHash) + '&hd=' + encodeURIComponent(box.dataset.vkHd || '4') : '&hd=2') + '&autoplay=1';
        f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock';
      } else {
        provider = 'youtube';
        f.src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.yt + '?autoplay=1&rel=0&hl=ru';
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      }
      f.allowFullscreen = true;
      f.title = box.dataset.title || 'Выпуск подкаста «Путь покорителя»';
      box.appendChild(f);
      box.dispatchEvent(new CustomEvent('pp:episode-player-open', {
        bubbles: true,
        detail: { provider: provider }
      }));
    }, { once: true });
  });
})();
