/* Согласование числительных по-русски: 1 запись, 2 записи, 5 записей. */
function plural(n, one, few, many) {
  n = Math.abs(n | 0);
  if (n % 10 === 1 && n % 100 !== 11) return one;
  if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return few;
  return many;
}

/* В Safari внешний SVG-фильтр может загружаться позже изображения. Дублируем
   цветовую матрицу прямо в документе и переключаем портреты на неё, когда DOM
   готов. Остальные изображения и обложки этот фильтр не затрагивает. */
(function () {
  if (document.getElementById('photo-tone-warm-editorial')) return;
  var ns = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(ns, 'svg');
  var filter = document.createElementNS(ns, 'filter');
  var matrix = document.createElementNS(ns, 'feColorMatrix');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  filter.setAttribute('id', 'photo-tone-warm-editorial');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  matrix.setAttribute('type', 'matrix');
  /* Значения держим равными assets/photo-tone.svg — это его копия для Safari.
     Меняешь тон там, меняй и здесь, иначе правка внешнего файла не видна. */
  matrix.setAttribute('values',
    '0.838 0.162 0 0 0  0.168 0.574 0.258 0 0  0 0.198 0.802 0 0.003  0 0 0 1 0');
  filter.appendChild(matrix);
  svg.appendChild(filter);
  document.body.appendChild(svg);
  document.documentElement.style.setProperty('--photo-tone',
    'url("#photo-tone-warm-editorial") saturate(.946) contrast(1.06) brightness(.997) sepia(.021)');
})();

function searchText(value) {
  return String(value || '').normalize('NFC').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
}

/* Фильтры каталога. Карточки уже отрендерены в HTML — JS только прячет лишние,
   поэтому без JS каталог остаётся полным и рабочим. Состояние живёт в URL. */
(function () {
  var list = document.getElementById('list');
  if (!list) return;

  var cards = [].slice.call(list.querySelectorAll('[data-topics]'));
  var chips = [].slice.call(document.querySelectorAll('.chip[data-season],.chip[data-topic],.chip[data-plat],.chip[data-book]'));
  var search = document.getElementById('q');
  var count = document.getElementById('count');
  var reset = document.getElementById('reset');
  var sortSel = document.getElementById('sort');
  var orgSel = document.getElementById('org');

  /* Исходный порядок — хронологический, он же вёрстка. Держим его копией,
     чтобы «сначала новые» возвращало ровно его, а не пересортировку по дате:
     у части выпусков даты нет, и они должны остаться там, где стояли. */
  var natural = cards.slice();

  var state = { seasons: [], topics: [], plats: [], book: false, q: '', sort: 'date', org: '' };

  var toggleFilters = document.getElementById('filter-toggle');
  var filters = document.getElementById('catalog-filters');
  if (toggleFilters && filters) {
    var mobile = matchMedia('(max-width:760px)');
    var expanded = false;
    function layoutFilters() {
      toggleFilters.hidden = !mobile.matches;
      filters.hidden = mobile.matches && !expanded;
      toggleFilters.setAttribute('aria-expanded', String(!filters.hidden));
    }
    toggleFilters.addEventListener('click', function () {
      expanded = !expanded;
      layoutFilters();
    });
    mobile.addEventListener('change', layoutFilters);
    layoutFilters();
  }

  function matches(card) {
    if (state.seasons.length && !state.seasons.includes(card.dataset.season)) return false;
    if (state.book && card.dataset.book !== '1') return false;
    /* Организация — «связан с», а не «место работы сейчас»: берётся из
       биографии героя, поэтому у одного человека их может быть несколько.
       Разделитель «|», а не запятая: в названиях встречаются запятые. */
    if (state.org) {
      var o = (card.dataset.orgs || '').split('|');
      if (o.indexOf(state.org) === -1) return false;
    }
    if (state.topics.length) {
      var t = card.dataset.topics.split(',');
      if (!state.topics.some(function (x) { return t.indexOf(x) > -1; })) return false;
    }
    if (state.plats.length) {
      var p = card.dataset.plats.split(',');
      if (!state.plats.some(function (x) { return p.indexOf(x) > -1; })) return false;
    }
    if (state.q) {
      var hay = searchText([card.dataset.search, card.dataset.title, card.dataset.orgs,
                            card.textContent].join(' '));
      var words = searchText(state.q).split(/\s+/).filter(Boolean);
      if (!words.every(function (w) { return hay.indexOf(w) > -1; })) return false;
    }
    return true;
  }

  // При равной длительности сохраняем порядок каталога. Неизвестные идут в конец.
  function duration(card) {
    return Number(card.dataset.seconds) || Number(card.dataset.min) * 60;
  }

  function reorder() {
    var order = natural;
    if (state.sort === 'short' || state.sort === 'long') {
      var sign = state.sort === 'short' ? 1 : -1;
      order = natural.slice().sort(function (a, b) {
        var x = duration(a), y = duration(b);
        var nx = !(x > 0), ny = !(y > 0);
        if (nx && ny) return 0;
        if (nx) return 1;
        if (ny) return -1;
        return (x - y) * sign;
      });
    }
    var frag = document.createDocumentFragment();
    order.forEach(function (c) { frag.appendChild(c); });
    list.appendChild(frag);
  }

  function apply(mode) {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = matches(c);
      c.hidden = !ok;
      if (ok) shown++;
    });
    reorder();
    if (toggleFilters) {
      var active = state.seasons.length + state.topics.length + state.plats.length + Number(state.book) +
                   Number(!!state.org) + Number(state.sort !== 'date');
      toggleFilters.textContent = 'Фильтры и порядок' + (active ? ' (' + active + ')' : '');
    }
    count.textContent = shown ? shown + ' ' + plural(shown, 'запись', 'записи', 'записей') : '';
    var empty = document.getElementById('empty');
    if (empty) empty.hidden = shown > 0;

    /* Нажатие чипа кладётся в историю: «Назад» должен снимать последний
       фильтр, а не выбрасывать со страницы вместе со всей выборкой.
       Ввод в поиск заменяет запись — иначе история засоряется посимвольно. */
    if (mode !== false) {
      var p = new URLSearchParams();
      if (state.seasons.length) p.set('sezon', state.seasons.join(','));
      if (state.topics.length) p.set('tema', state.topics.join(','));
      if (state.plats.length) p.set('gde', state.plats.join(','));
      if (state.book) p.set('kniga', '1');
      if (state.q) p.set('q', state.q);
      if (state.sort !== 'date') p.set('poryadok', state.sort);
      if (state.org) p.set('org', state.org);
      var qs = p.toString();
      var url = qs ? '?' + qs : location.pathname;
      /* Без сверки повторное нажатие плодило бы одинаковые записи в истории. */
      if (url !== (location.search || location.pathname)) {
        history[mode === 'replace' ? 'replaceState' : 'pushState'](null, '', url);
      }
    }
  }

  function syncChips() {
    chips.forEach(function (b) {
      var on = b.dataset.season ? state.seasons.includes(b.dataset.season)
             : b.dataset.topic ? state.topics.indexOf(b.dataset.topic) > -1
             : b.dataset.plat ? state.plats.indexOf(b.dataset.plat) > -1
             : state.book;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (search) search.value = state.q;
    if (sortSel) sortSel.value = state.sort;
    if (orgSel) orgSel.value = state.org;
  }

  function toggle(arr, v) {
    var i = arr.indexOf(v);
    if (i > -1) arr.splice(i, 1); else arr.push(v);
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.season) toggle(state.seasons, b.dataset.season);
      else if (b.dataset.topic) toggle(state.topics, b.dataset.topic);
      else if (b.dataset.plat) toggle(state.plats, b.dataset.plat);
      else state.book = !state.book;
      syncChips(); apply('push');
    });
  });

  if (search) {
    search.addEventListener('input', function () { state.q = search.value.trim(); apply('replace'); });
  }

  if (sortSel) {
    sortSel.addEventListener('change', function () {
      state.sort = sortSel.value; apply('push');
    });
  }

  if (orgSel) {
    orgSel.addEventListener('change', function () {
      state.org = orgSel.value; apply('push');
    });
  }

  if (reset) {
    reset.addEventListener('click', function () {
      state = { seasons: [], topics: [], plats: [], book: false, q: '', sort: 'date', org: '' };
      syncChips(); apply('push');
      if (search) search.focus();
    });
  }

  // восстановление из URL при загрузке и по кнопке «назад»
  function fromUrl() {
    var p = new URLSearchParams(location.search);
    state.seasons = (p.get('sezon') || '').split(',').filter(function (season) {
      return season && cards.some(function (c) { return c.dataset.season === season; });
    });
    state.topics = (p.get('tema') || '').split(',').filter(Boolean);
    state.plats = (p.get('gde') || '').split(',').filter(Boolean);
    state.book = p.get('kniga') === '1';
    state.q = p.get('q') || '';
    var s = p.get('poryadok');
    state.sort = (s === 'short' || s === 'long') ? s : 'date';
    /* Значение из адреса сверяется со списком в разметке: чужой ?org=
       не должен обнулять выдачу без объяснений. */
    var o = p.get('org') || '';
    var known = !o;
    if (o && orgSel) {
      known = [].some.call(orgSel.options, function (x) { return x.value === o; });
    }
    state.org = known ? o : '';
    syncChips(); apply(false);
  }
  window.addEventListener('popstate', fromUrl);
  fromUrl();
})();

/* Поиск по всему сайту. Индекс подгружается один раз при первом вводе,
   дальше всё считается в браузере — сервер не нужен. Запрос живёт в адресе,
   поэтому результатом можно поделиться ссылкой. */
(function () {
  var input = document.getElementById('gq');
  var out = document.getElementById('gq-out');
  var count = document.getElementById('gq-count');
  var empty = document.getElementById('gq-empty');
  if (!input || !out) return; // Страница героев использует собственный поиск с тем же id.
  var idx = null, timer = null, loading = false;
  var more = document.createElement('button');
  more.type = 'button';
  more.className = 'chip';
  more.textContent = 'Показать ещё';
  more.hidden = true;
  out.after(more);

  function esc(s) {
    return s.replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function highlight(text, words) {
    text = text.normalize('NFC');
    var hay = searchText(text);
    if (hay.length !== text.length) return esc(text);
    var ranges = [];
    words.forEach(function (w) {
      for (var i = hay.indexOf(w); i !== -1; i = hay.indexOf(w, i + w.length)) {
        ranges.push([i, i + w.length]);
      }
    });
    var pos = 0, result = '';
    ranges.sort(function (a,b) { return a[0] - b[0] || b[1] - a[1]; });
    ranges.forEach(function (r) {
      if (r[0] < pos) return;
      result += esc(text.slice(pos, r[0])) + '<mark>' + esc(text.slice(r[0], r[1])) + '</mark>';
      pos = r[1];
    });
    return result + esc(text.slice(pos));
  }

  // Прямые заходы с q уже учитываются при инициализации счётчика.
  // Виртуальный просмотр передаёт факт поиска без текста, введённого в поле.
  var lastSearch = searchText((new URLSearchParams(location.search).get('q') || '').trim());
  var visibleSearch = '', searchTimer;
  function recordSearch() {
    clearTimeout(searchTimer);
    if (!visibleSearch || visibleSearch === lastSearch || typeof window.ym !== 'function') return;
    try {
      window.ym(111842396, 'hit', location.pathname + '?q=internal', {
        title: 'Результаты поиска — Путь покорителя',
        referer: location.pathname
      });
      lastSearch = visibleSearch;
    } catch (e) { /* Сбой счётчика не должен мешать поиску. */ }
  }
  input.addEventListener('input', function () { clearTimeout(searchTimer); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing && visibleSearch === searchText(input.value.trim())) recordSearch();
  });
  out.addEventListener('click', function (e) {
    if (e.target.closest('a')) recordSearch();
  }, true);

  function render(q) {
    var words = Array.from(new Set(searchText(q).split(' ').filter(Boolean)));
    out.textContent = '';
    more.hidden = true;
    count.textContent = '';
    empty.hidden = true;
    clearTimeout(searchTimer);
    visibleSearch = searchText(q.trim());
    if (!words.length) { lastSearch = ''; return; }
    var hits = idx.filter(function (it) {
      return words.every(function (w) { return it.hay.includes(w); });
    });
    function rank(it) {
      return (it.k === 'выпуск' ? 0 : 2) + (searchText(it.t).includes(words[0]) ? 0 : 1);
    }
    hits.sort(function (a, b) { return rank(a) - rank(b); });
    count.textContent = hits.length ? hits.length + ' ' + plural(hits.length, 'результат', 'результата', 'результатов') : '';
    empty.hidden = hits.length > 0;
    var pos = 0;
    function appendPage(focus) {
      var offset = pos;
      var batch = hits.slice(pos, pos + 60);
      out.insertAdjacentHTML('beforeend', batch.map(function (it) {
        return '<li class="sr-item"><a href="../' + esc(it.u) + '">' +
          '<span class="sr-kind">' + esc(it.k) + '</span>' +
          '<b>' + highlight(it.t, words) + '</b>' +
          '<i>' + esc(it.s) + '</i></a></li>';
      }).join(''));
      pos += batch.length;
      more.hidden = pos >= hits.length;
      if (focus && batch.length) out.children[offset].querySelector('a').focus();
    }
    more.onclick = function () { appendPage(true); };
    appendPage(false);
    if (visibleSearch !== lastSearch) searchTimer = setTimeout(recordSearch, 1100);
  }

  function run() {
    var q = input.value.trim();
    var url = new URL(location.href);
    if (q) url.searchParams.set('q', q);
    else url.searchParams.delete('q');
    if (url.href !== location.href) history.replaceState(history.state, '', url.href);
    if (!q || idx) return render(q);
    if (loading) return;
    loading = true;
    fetch('index.json?v=20261213-fixes').then(function (r) {
      if (!r.ok) throw Error('search');
      return r.json();
    }).then(function (rows) {
      rows.forEach(function (it) { it.hay = searchText([it.t, it.s, it.x].join(' ')); });
      idx = rows;
      render(input.value.trim());
    }).catch(function () {
      if (input.value.trim()) count.textContent = 'Не удалось загрузить индекс поиска.';
    }).finally(function () { loading = false; });
  }

  input.addEventListener('input', function () {
    clearTimeout(timer);
    if (!input.value.trim()) run();
    else timer = setTimeout(run, 120);
  });

  var start = new URLSearchParams(location.search).get('q');
  if (start) { input.value = start; run(); }
})();

/* Интерактив ленты цитат: поиск, фильтр по частям, перемешивание,
   копирование и ссылка на конкретную цитату. */
(function () {
  var list = document.getElementById('q-list');
  if (!list) return;
  var cards = [].slice.call(list.children);
  var chips = [].slice.call(document.querySelectorAll('.chip[data-qpart]'));
  var search = document.getElementById('qq');
  var count = document.getElementById('q-count');
  var empty = document.getElementById('q-empty');
  var parts = [], query = '';

  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = (!parts.length || parts.indexOf(c.dataset.part) > -1) &&
               (!query || query.split(/\s+/).every(function (w) {
                 return searchText(c.dataset.search).indexOf(w) > -1;
               }));
      c.hidden = !ok;
      if (ok) shown++;
    });
    count.textContent = (parts.length || query) ? shown + ' ' + plural(shown, 'цитата', 'цитаты', 'цитат') : '';
    empty.hidden = shown > 0;
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      var i = parts.indexOf(b.dataset.qpart);
      if (i > -1) parts.splice(i, 1); else parts.push(b.dataset.qpart);
      b.setAttribute('aria-pressed', i === -1 ? 'true' : 'false');
      apply();
    });
  });
  if (search) search.addEventListener('input', function () {
    query = searchText(search.value.trim()); apply();
  });

  var shuffle = document.getElementById('q-shuffle');
  if (shuffle) shuffle.addEventListener('click', function () {
    cards.sort(function () { return Math.random() - 0.5; })
         .forEach(function (c) { list.appendChild(c); });
    window.scrollTo({ top: list.getBoundingClientRect().top + window.scrollY - 120 });
  });

  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1400);
  }

  list.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button');
    if (!btn) return;
    var card = btn.closest('.q-card');
    if (btn.hasAttribute('data-copy')) {
      navigator.clipboard.writeText('«' + card.dataset.quote + '» — ' + card.dataset.author)
        .then(function () { flash(btn, 'Скопировано ✓'); });
    }
    if (btn.hasAttribute('data-share')) {
      var url = location.origin + location.pathname + '#' + card.id;
      if (navigator.share) {
        navigator.share({ text: '«' + card.dataset.quote + '» — ' + card.dataset.author, url: url });
      } else {
        navigator.clipboard.writeText(url).then(function () { flash(btn, 'Ссылка ✓'); });
      }
    }
  });

  // пришли по ссылке на цитату — подсветить и показать, даже если фильтр её прятал
  if (location.hash && /^#q-\d+$/.test(location.hash)) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) {
      target.hidden = false;
      target.scrollIntoView({ block: 'center' });
    }
  }
})();

/* Полоса прочитанного: показывается только там, где есть длинный текст —
   на страницах глав. Считается по позиции самой статьи, а не всей страницы,
   чтобы блоки после текста не смазывали прогресс. */
(function () {
  var bar = document.getElementById('readbar');
  var art = document.querySelector('.ch-body');
  if (!bar || !art) return;
  function upd() {
    var r = art.getBoundingClientRect();
    var total = r.height - window.innerHeight;
    var done = total > 0 ? Math.min(Math.max(-r.top / total, 0), 1) : 0;
    bar.style.width = (done * 100).toFixed(1) + '%';
  }
  addEventListener('scroll', upd, { passive: true });
  addEventListener('resize', upd);
  upd();
})();


/* Клавиша «/» ставит курсор в поиск — привычка тех, кто много читает. */
(function () {
  addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || ev.metaKey || ev.ctrlKey) return;
    var t = ev.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA') return;
    var f = document.getElementById('q') || document.getElementById('qq');
    if (f) { ev.preventDefault(); f.focus(); }
  });
})();

/* Первый экран: нейронная сеть над абстрактным рельефом.
   Узлы объединены в кластеры, связи ветвятся кривыми, а по веткам
   изредка проходят импульсы — визуальная модель мышления и передачи
   знания. Всё рисуется в canvas: ни картинок, ни библиотек. */
(function () {
  var cv = document.getElementById('sky');
  if (!cv) return;
  var ctx = cv.getContext('2d');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var THEME = {
    sky0: [18, 35, 51],                           // от зенита к горизонту
    sky1: [55, 88, 104],
    rock: [25, 38, 47],
  };

  // Палитра сети: холодные тона неба плюс фирменный красный только на сигнал.
  var C_NODE = [201, 212, 223], C_EDGE = [126, 166, 194],
      C_WEAK = [143, 168, 186], C_SIG  = [218, 52, 51];

  var W, H, dpr, ridge, mouse = { x: -1e4, y: -1e4 }, touch = false;
  var nodes = [], edges = [], signals = [], born = 0;
  var running = false, raf = 0;

  function ridgeY(x) {                            // силуэт хребта
    // Слева хребет прижат к низу, вершина смещена вправо: текст первого
    // экрана живёт в левой колонке, и склон не должен в него въезжать.
    var t = x / W;
    var ramp = 0.35 + 0.65 * t * t;
    var h = 0.20 + 0.10 * Math.sin(t * 4.6 + 0.8)
                 + 0.16 * Math.exp(-Math.pow((t - 0.74) * 4.6, 2))
                 + 0.04 * Math.sin(t * 10.7);
    return H - H * h * ramp;
  }

  /* Сеть строится один раз на размер экрана, а не каждый кадр.
     Узлы садятся кластерами в полосе между колонками: слева заголовок,
     справа карточка выпуска — там плотность минимальная. */
  function createNetwork() {
    nodes = []; edges = []; signals = []; born = performance.now();
    var target = W < 640 ? 20 : W < 1024 ? 30 : 40;
    var hubs = W < 640 ? 3 : W < 1024 ? 4 : 5;
    var floor = Math.min.apply(null, ridge.map(function (r) { return r[1]; }));
    var bottom = Math.max(H * 0.16, floor - 18);   // не залезаем на склон

    // Центры кластеров: 45–78% ширины — самая плотная зона.
    var centers = [];
    for (var c = 0; c < hubs; c++) {
      centers.push({
        x: W * (0.44 + 0.36 * (c + 0.5) / hubs + (Math.random() - 0.5) * 0.05),
        y: bottom * (0.22 + 0.56 * Math.random()),
      });
    }

    function push(x, y, cluster, big) {
      if (x < 8 || x > W - 8 || y < 10 || y > bottom) return;
      nodes.push({
        x: x, y: y, bx: x, by: y, c: cluster,
        r: big ? 4 + Math.random() * 2 : 1 + Math.random() * 1.5,
        big: !!big, ph: Math.random() * 6.283, sp: 0.15 + Math.random() * 0.25,
        amp: 3 + Math.random() * 5, glow: 0, d: Math.random() * 420,
      });
    }

    centers.forEach(function (p, ci) { push(p.x, p.y, ci, true); });
    var per = Math.ceil((target - centers.length) / centers.length);
    centers.forEach(function (p, ci) {
      for (var i = 0; i < per; i++) {
        var a = Math.random() * 6.283, d = 40 + Math.random() * 130;
        push(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7, ci, false);
      }
    });
    // немного одиночек, чтобы сеть не читалась как ровные розетки
    for (var s = 0; s < 3; s++)
      push(W * (0.30 + Math.random() * 0.62), bottom * Math.random(), -1, false);

    /* Связи: каждый узел тянется к 2–3 ближайшим. Пара «i-j» запоминается
       один раз, поэтому решётка не зарастает и треугольники не копятся. */
    var seen = {};
    nodes.forEach(function (n, i) {
      var near = nodes.map(function (m, j) {
        return { j: j, d: (m.x - n.x) * (m.x - n.x) + (m.y - n.y) * (m.y - n.y) };
      }).filter(function (o) { return o.j !== i; })
        .sort(function (a, b) { return a.d - b.d; })
        .slice(0, n.big ? 3 : 2);
      near.forEach(function (o) {
        var key = Math.min(i, o.j) + ':' + Math.max(i, o.j);
        if (seen[key] || o.d > 62500) return;       // длиннее 250 px не тянем
        seen[key] = 1;
        var a = nodes[i], b = nodes[o.j];
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        var nx = -(b.y - a.y), ny = b.x - a.x;
        var len = Math.sqrt(nx * nx + ny * ny) || 1;
        var bend = (Math.random() - 0.5) * Math.min(46, Math.sqrt(o.d) * 0.32);
        edges.push({
          a: i, b: o.j,
          cx: mx + nx / len * bend, cy: my + ny / len * bend,
          main: a.big || b.big, act: 0, d: Math.random() * 500,
        });
      });
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ridge = [];
    for (var x = 0; x <= W; x += 5) ridge.push([x, ridgeY(x)]);
    createNetwork();
  }

  function rgb(c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  }

  // Края растворяем: слева и справа сеть уходит в ноль, текст не спорит с линиями.
  function edgeMask(x) {
    var l = Math.min(1, Math.max(0, (x / W - 0.16) / 0.20));
    var r = Math.min(1, Math.max(0, (0.99 - x / W) / 0.12));
    return Math.min(l, r);
  }

  function drift(now) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var t = now / 1000 * n.sp + n.ph;
      n.x = n.bx + Math.cos(t) * n.amp;
      n.y = n.by + Math.sin(t * 0.78) * n.amp * 0.7;
      if (!touch) {                                 // мягкая тяга к указателю
        var dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 130) {
          var f = (1 - d / 130);
          n.x += dx / (d || 1) * f * 4;
          n.y += dy / (d || 1) * f * 4;
          n.glow = Math.max(n.glow, f);
        }
      }
      n.glow *= 0.94;
    }
  }

  function drawEdges(now, appear) {
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i], a = nodes[e.a], b = nodes[e.b];
      var k = appear === 1 ? 1 : Math.min(1, Math.max(0, (appear * 1400 - 380 - e.d) / 520));
      if (k <= 0) continue;
      var m = Math.min(edgeMask(a.x), edgeMask(b.x));
      if (m <= 0.01) continue;
      var base = (e.main ? 0.20 : 0.11) * m;
      var al = Math.min(0.65, base + e.act * 0.45);
      ctx.strokeStyle = rgb(e.main ? C_EDGE : C_WEAK, al);
      ctx.lineWidth = e.main ? 1.1 : 0.7;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (k < 1) {                                  // связи прорисовываются
        var t = k, cx = a.x + (e.cx - a.x) * t, cy = a.y + (e.cy - a.y) * t;
        var ex = a.x + (b.x - a.x) * t, ey = a.y + (b.y - a.y) * t;
        ctx.quadraticCurveTo(cx, cy, ex, ey);
      } else if (e.main) ctx.quadraticCurveTo(e.cx, e.cy, b.x, b.y);
      else ctx.lineTo(b.x, b.y);
      ctx.stroke();
      e.act *= 0.93;
    }
  }

  function drawNodes(appear) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var k = appear === 1 ? 1 : Math.min(1, Math.max(0, (appear * 1400 - n.d) / 420));
      if (k <= 0) continue;
      var m = edgeMask(n.x);
      if (m <= 0.01) continue;
      if (n.big) {                                  // едва заметный ореол, без glow
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 3.1, 0, 6.283);
        ctx.fillStyle = rgb(C_SIG, 0.05 * k * m + n.glow * 0.13);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * (1 + n.glow * 0.25), 0, 6.283);
      ctx.fillStyle = rgb(C_NODE, (n.big ? 0.72 : 0.5) * k * m * (1 + n.glow * 0.5));
      ctx.fill();
    }
  }

  function drawSignals(dt) {
    for (var i = signals.length - 1; i >= 0; i--) {
      var s = signals[i], e = edges[s.e];
      if (!e) { signals.splice(i, 1); continue; }
      s.p += s.v * dt;
      if (s.p >= 1) { signals.splice(i, 1); e.act = 1; continue; }
      var a = nodes[e.a], b = nodes[e.b], t = s.p, u = 1 - t;
      var x = u * u * a.x + 2 * u * t * e.cx + t * t * b.x;
      var y = u * u * a.y + 2 * u * t * e.cy + t * t * b.y;
      var m = edgeMask(x);
      if (m <= 0.01) continue;
      var fade = Math.sin(Math.PI * t);
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, 6.283);
      ctx.fillStyle = rgb(C_SIG, 0.16 * fade * m);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, 6.283);
      ctx.fillStyle = rgb(C_SIG, 0.85 * fade * m);
      ctx.fill();
      e.act = Math.max(e.act, fade);
    }
  }

  var nextSignal = 0;
  function spawnSignal(now) {
    if (now < nextSignal || signals.length >= 2 || !edges.length) return;
    nextSignal = now + 2000 + Math.random() * 2000;
    var tries = 0, e;
    do { e = (Math.random() * edges.length) | 0; tries++; }
    while (tries < 8 && edgeMask(nodes[edges[e].a].x) < 0.5);
    signals.push({ e: e, p: 0, v: 0.6 + Math.random() * 0.5 });
  }

  var last = 0;
  function frame(now) {
    now = now || performance.now();
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    var p = THEME;
    var appear = still ? 1 : Math.min(1, (now - born) / 1400);

    var g = ctx.createLinearGradient(0, 0, 0, H);   // небо
    g.addColorStop(0, rgb(p.sky0, 1));
    g.addColorStop(1, rgb(p.sky1, 1));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    if (!still) { drift(now); spawnSignal(now); }
    drawEdges(now, appear);
    if (!still) drawSignals(dt);
    drawNodes(appear);

    ctx.beginPath();                                // склон
    ctx.moveTo(0, H);
    for (var i = 0; i < ridge.length; i++) ctx.lineTo(ridge[i][0], ridge[i][1]);
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = rgb(p.rock, 0.94); ctx.fill();


    ctx.beginPath();                                // красная нить пути
    for (i = 0; i < ridge.length; i++)
      i ? ctx.lineTo(ridge[i][0], ridge[i][1] - 1) : ctx.moveTo(ridge[i][0], ridge[i][1] - 1);
    ctx.strokeStyle = 'rgba(218,52,51,.85)'; ctx.lineWidth = 1.6; ctx.stroke();

    var peak = ridge.reduce(function (u, v) { return v[1] < u[1] ? v : u; });
    ctx.beginPath(); ctx.arc(peak[0], peak[1] - 4, 3.2, 0, 6.283);
    ctx.fillStyle = '#DA3433'; ctx.fill();

    if (!still && running) raf = requestAnimationFrame(frame);
  }

  function drawFrame() { frame(performance.now()); }   // одиночный кадр

  function start() {
    if (running || still) return;
    running = true; last = 0; raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  var host = cv.parentNode;

  host.addEventListener('pointermove', function (ev) {
    if (ev.pointerType === 'touch') { touch = true; return; }
    var r = cv.getBoundingClientRect();
    mouse.x = ev.clientX - r.left; mouse.y = ev.clientY - r.top;
  });
  host.addEventListener('pointerleave', function () { mouse.x = mouse.y = -1e4; });

  var rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { resize(); drawFrame(); }, 160);
  });

  // считаем только пока первый экран на виду и вкладка активна
  document.addEventListener('visibilitychange', function () {
    document.hidden ? stop() : start();
  });

  resize();
  if (still) drawFrame();
  else if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      en[0].isIntersecting ? start() : stop();
    }, { threshold: 0 }).observe(cv);
  } else start();
})();

/* Счётчики: числа набегают при появлении в кадре. Без JS в разметке нули,
   поэтому данные зашиты в data-n и подставляются сразу же как фолбэк. */
(function () {
  var els = [].slice.call(document.querySelectorAll('[data-n]'));
  if (!els.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.textContent = el.dataset.n; });
    return;
  }
  // Число зануляется только в момент, когда элемент реально попал в кадр, —
  // прямо перед разгоном. Если элемент так и не увидели (короткий экран,
  // рендер соц-карточки, скриншот), в нём остаётся настоящее значение из data-n,
  // а не «0».
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      var end = +en.target.dataset.n, t0 = null;
      (function tick(t) {
        if (!t0) t0 = t;
        var k = Math.min((t - t0) / 900, 1);
        en.target.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(tick);
      })(performance.now());
    });
  }, { threshold: 0.6 });
  els.forEach(function (el) { io.observe(el); });
})();

/* Ротация цитаты на главной: пул зашит в страницу при сборке,
   при каждом открытии показывается случайная. Без JS остаётся первая. */
(function () {
  var pool = document.getElementById('rq-pool');
  if (!pool) return;
  var list = JSON.parse(pool.textContent);
  var bq = document.querySelector('#rq p');
  var cite = document.getElementById('rq-a');
  var next = document.getElementById('rq-next');

  function show(q) {
    bq.textContent = q.t;
    cite.innerHTML = '<a href="' + q.u + '" style="text-decoration:none;color:inherit">' + q.a + '</a>';
  }
  function pick() { return list[Math.floor(Math.random() * list.length)]; }

  if (bq) show(pick());
  if (next) {
    next.hidden = false;
    next.addEventListener('click', function () { show(pick()); });
  }
})();

/* Появление блоков при скролле. Без JS всё остаётся видимым — класс .reveal
   ставится здесь же, а не в разметке, поэтому ничего не пропадает. */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px' });
  [].slice.call(document.querySelectorAll('[data-reveal]')).forEach(function (el) {
    el.classList.add('reveal'); io.observe(el);
  });
})();

/* ------------------------------------------------------------------ фигуры
   Четыре анимированные схемы из предметного мира героев. Это не «наука
   вообще» со светящейся ДНК: каждая рисует ровно тот объект, которым герой
   занимается, и ведёт на его выпуск.

   Всё на чистом canvas 2D, без библиотек. Считаем только когда фигура на
   экране — IntersectionObserver; при системной настройке «уменьшить
   движение» рисуем один статичный кадр. */
(function () {
  var INK = '27,28,26', RED = '218,52,51';

  function setup(cv, draw) {
    var ctx = cv.getContext('2d'), W, H, t = 0, run = false;
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var group = cv.closest('details');

    function resize() {
      if (group && !group.open) return;
      var dpr = Math.min(devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Изменение размера очищает canvas даже у остановленной за экраном схемы.
      if (W && H) draw(ctx, W, H, still ? 600 : t);
    }
    if (group) group.addEventListener('toggle', resize);

    function frame() {
      if (!run) return;
      ctx.clearRect(0, 0, W, H);
      draw(ctx, W, H, t += 1);
      requestAnimationFrame(frame);
    }

    addEventListener('resize', resize);
    resize();
    if (still) return;
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && !run) { run = true; requestAnimationFrame(frame); }
        else if (!e.isIntersecting) run = false;
      });
    }, { rootMargin: '80px' }).observe(cv);
  }

  /* Кристаллическая решётка: куб 3×3×3, изометрия, медленный поворот.
     Расположение атомов определяет свойства материала — это и есть предмет
     работы Оганова. */
  function lattice3d(ctx, W, H, t) {
    var n = 3, a = t / 260, s = Math.min(W, H) * 0.19, cx = W / 2, cy = H / 2, p = [];
    for (var x = 0; x < n; x++) for (var y = 0; y < n; y++) for (var z = 0; z < n; z++) {
      var ox = (x - 1) * s, oy = (y - 1) * s, oz = (z - 1) * s;
      var rx = ox * Math.cos(a) - oz * Math.sin(a);
      var rz = ox * Math.sin(a) + oz * Math.cos(a);
      var k = 1 + rz / (s * 7);                       // слабая перспектива
      p.push({ x: cx + rx * k, y: cy + (oy - rz * 0.36) * k, z: rz, k: k,
               i: x + ',' + y + ',' + z, gx: x, gy: y, gz: z });
    }
    p.sort(function (u, v) { return u.z - v.z; });
    ctx.lineWidth = 1;
    p.forEach(function (u) {
      p.forEach(function (v) {
        var d = Math.abs(u.gx - v.gx) + Math.abs(u.gy - v.gy) + Math.abs(u.gz - v.gz);
        if (d !== 1) return;
        ctx.strokeStyle = 'rgba(' + INK + ',' + (0.06 + 0.1 * u.k) + ')';
        ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(v.x, v.y); ctx.stroke();
      });
    });
    p.forEach(function (u) {
      var core = u.gx === 1 && u.gy === 1 && u.gz === 1;     // атом замещения
      ctx.fillStyle = core ? 'rgba(' + RED + ',.9)' : 'rgba(' + INK + ',' + (0.25 + 0.35 * u.k) + ')';
      ctx.beginPath(); ctx.arc(u.x, u.y, (core ? 4.4 : 2.6) * u.k, 0, 6.2832); ctx.fill();
    });
  }

  /* Траектория оптимизации: линии уровня и спуск к минимуму.
     Шаги укорачиваются — так и работает градиентный метод. */
  function descent(ctx, W, H, t) {
    var cx = W * 0.56, cy = H * 0.54, s = Math.min(W, H) * 0.4;
    ctx.lineWidth = 1;
    for (var i = 1; i <= 6; i++) {                  // овраг: эллипсы под наклоном
      ctx.strokeStyle = 'rgba(' + INK + ',' + (0.16 - i * 0.017) + ')';
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * i * 0.17, s * i * 0.085, -0.5, 0, 6.2832);
      ctx.stroke();
    }
    var steps = 22, prog = (t / 2.4) % (steps + 26);
    var px = cx - s * 0.95, py = cy - s * 0.34;
    ctx.strokeStyle = 'rgba(' + RED + ',.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (var k = 1; k <= Math.min(prog, steps); k++) {
      var d = Math.pow(0.82, k);
      px += (cx - px) * 0.42 + Math.sin(k * 2.1) * s * 0.1 * d;
      py += (cy - py) * 0.42 + Math.cos(k * 2.7) * s * 0.06 * d;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(' + RED + ',1)';
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(' + INK + ',.5)';
    ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, 6.2832); ctx.fill();
  }

  /* Скрытые колебания: видимый режим затухает, а рядом живёт второй
     аттрактор, который не найти, стартовав из очевидной точки. */
  function oscill(ctx, W, H, t) {
    var m = 18, w = W - m * 2, h = H - m * 2, mid = m + h / 2;
    ctx.strokeStyle = 'rgba(' + INK + ',.14)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(m, mid); ctx.lineTo(m + w, mid); ctx.stroke();

    function curve(color, width, amp, decay, freq, phase, from) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      for (var i = 0; i <= w; i++) {
        var u = i / w, x = m + i;
        var y = mid - Math.sin(u * freq + phase) * h * amp * Math.exp(-u * decay);
        if (u < from) { ctx.moveTo(x, y); continue; }
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    var ph = -t / 46;
    curve('rgba(' + INK + ',.42)', 1.4, 0.34, 1.9, 17, ph, 0);
    curve('rgba(' + RED + ',.8)', 1.6, 0.15, -0.15, 9, ph * 0.6, 0.42);
  }

  /* Граф связей: случайные точки, рёбра между близкими. Красным — клика,
     плотно связанная группа: то, что ищут в комбинаторике графов. */
  function graph(ctx, W, H, t) {
    var N = 26, pts = graph.p;
    if (!pts || pts.length !== N || graph.w !== W) {
      graph.w = W; pts = graph.p = [];
      for (var i = 0; i < N; i++) pts.push({
        x: Math.random(), y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0009, vy: (Math.random() - 0.5) * 0.0009,
        c: i < 5,
      });
    }
    var m = 14, w = W - m * 2, h = H - m * 2, R = 0.3;
    pts.forEach(function (p) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > 1) p.vx *= -1;
      if (p.y < 0 || p.y > 1) p.vy *= -1;
      p.X = m + p.x * w; p.Y = m + p.y * h;
    });
    ctx.lineWidth = 1;
    for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) {
      var a = pts[i], b = pts[j];
      var d = Math.hypot(a.x - b.x, a.y - b.y);
      var clique = a.c && b.c;
      if (d > R && !clique) continue;
      var o = clique ? 0.55 : 0.22 * (1 - d / R);
      ctx.strokeStyle = (clique ? 'rgba(' + RED + ',' : 'rgba(' + INK + ',') + o + ')';
      ctx.beginPath(); ctx.moveTo(a.X, a.Y); ctx.lineTo(b.X, b.Y); ctx.stroke();
    }
    pts.forEach(function (p) {
      ctx.fillStyle = p.c ? 'rgba(' + RED + ',.9)' : 'rgba(' + INK + ',.45)';
      ctx.beginPath(); ctx.arc(p.X, p.Y, p.c ? 3.4 : 2.4, 0, 6.2832); ctx.fill();
    });
  }

  var kinds = { lattice3d: lattice3d, descent: descent, oscill: oscill, graph: graph };
  Object.assign(kinds, window.__figs2 || {});   // семь фигур из второго блока
  window.__figs1 = kinds;
  window.__figSetup = setup;
})();

/* Карточка первого экрана: показываем последний выпуск, зашитый в разметку.
   Раньше скрипт подменял его случайным героем из пула. Это ломало приоритет
   загрузки: браузер тянул первое изображение с fetchpriority="high", а через
   мгновение показывал другое — лишний трафик и заметный подскок кадра.
   Пул оставлен в разметке: он ещё пригодится, если понадобится ручной выбор
   «Выбор Александра», но автоматически ничего не подменяется. */

/* Ролик во всю ширину: включаем, когда доехали до блока, и глушим, когда
   уехали. Файл в десять мегабайт не должен тянуться у тех, кто до него не
   долистал, поэтому preload="none" в разметке, а load() зовём вручную.
   При системной настройке «уменьшить движение» остаётся постер. */
(function () {
  var v = document.getElementById('reel');
  if (!v) return;
  var btn = document.querySelector('.reel-sound');
  var sec = document.querySelector('.reel');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var loaded = false;

  if (btn) btn.addEventListener('click', function () {
    if (!loaded) { v.load(); loaded = true; }
    v.muted = !v.muted;
    v.volume = 1;
    syncSound();

    // На Safari звук разрешается только как прямое следствие клика. Поэтому
    // play() вызывается в том же обработчике, даже если ролик был остановлен
    // браузером при прокрутке или в режиме энергосбережения.
    if (v.paused) {
      var promise = v.play();
      if (promise && promise.then) {
        promise.then(function () { blocked(false); }, function () {
          v.muted = true;
          syncSound();
          blocked(true);
        });
      }
    } else {
      blocked(false);
    }
  });

  function syncSound() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(!v.muted));
    btn.textContent = v.muted ? 'Включить звук' : 'Выключить звук';
  }
  v.addEventListener('volumechange', syncSound);

  if (still) { if (btn) btn.hidden = true; return; }

  // Браузер вправе отказать в автовоспроизведении: режим энергосбережения на
  // iPhone, экономия трафика, настройки сайта. Раньше в этом случае оставался
  // молчаливый постер и запустить ролик было нечем. Теперь отказ виден:
  // кнопка превращается в «Смотреть», а клик — это уже жест пользователя,
  // и его браузер не блокирует никогда.
  function blocked(on) {
    if (btn) btn.textContent = on ? 'Смотреть'
      : (v.muted ? 'Включить звук' : 'Выключить звук');
    if (!sec) return;
    on ? sec.setAttribute('data-blocked', '') : sec.removeAttribute('data-blocked');
  }

  function start() {
    if (!loaded) { v.load(); loaded = true; }
    v.play().then(function () { blocked(false); },
                  function () { blocked(true); });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) start();
        else if (!v.paused) v.pause();
      });
    }, { rootMargin: '200px' }).observe(v);
  } else {
    start();                                     // старый браузер — просто пробуем
  }
})();

/* Мобильное меню. Раньше было на <details>: работало без JS, но экранный
   диктор не объявлял состояние. Теперь <button> с aria-expanded, закрытие
   по Escape и по клику вне меню, возврат фокуса на кнопку — как требует
   доступность. Без JS меню не откроется, поэтому в разметке рядом остаётся
   основная навигация. */
(function () {
  var box = document.querySelector('.menu');
  if (!box) return;
  var btn = box.querySelector('.menu-btn');
  var panel = box.querySelector('.menu-panel');
  if (!btn || !panel) return;

  function setOpen(on) {
    panel.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    btn.setAttribute('aria-label', on ? 'Закрыть меню' : 'Открыть меню');
    on ? box.setAttribute('data-open', '') : box.removeAttribute('data-open');
  }

  // При возврате из кеша браузер восстанавливает и открытое меню, и фильтры.
  window.addEventListener('pageshow', function (e) {
    if (e.persisted && !panel.hidden) setOpen(false);
  });

  btn.addEventListener('click', function () {
    var willOpen = panel.hidden;
    setOpen(willOpen);
    if (willOpen) {
      var first = panel.querySelector('a');
      if (first) first.focus();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || panel.hidden) return;
    setOpen(false);
    btn.focus();                                   // фокус возвращается на кнопку
  });

  document.addEventListener('click', function (e) {
    if (!panel.hidden && !box.contains(e.target)) setOpen(false);
  });

  // Меню закрывается, когда фокус ушёл наружу. Но на тач-экранах при касании
  // ссылки relatedTarget пустой: браузер сначала снимает фокус и только потом
  // отдаёт клик. Раньше меню успевало закрыться — и переход не срабатывал.
  // Поэтому пустой relatedTarget не считаем уходом фокуса.
  box.addEventListener('focusout', function (e) {
    if (panel.hidden || !e.relatedTarget) return;
    if (!box.contains(e.relatedTarget)) setOpen(false);
  });
})();

/* ------------------------------------------------- схемы открытий (вторая часть)
   Ещё семь фигур из областей героев. Правила те же: тушь по бумаге, один
   красный акцент, чистый canvas, счёт только когда фигура на экране. */
(function () {
  var INK = '27,28,26', RED = '218,52,51';

  /* Контейнерная виртуализация: одно ядро внизу, над ним лёгкие контейнеры.
     Они появляются и гаснут за доли секунды — в этом и была суть технологии,
     в отличие от виртуальных машин со своей копией системы. */
  function containers(ctx, W, H, t) {
    var m = 26, base = H - m - 18, w = W - m * 2, n = 7, bw = w / n;
    ctx.strokeStyle = 'rgba(' + INK + ',.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(m, base); ctx.lineTo(m + w, base); ctx.stroke();
    for (var i = 0; i < n; i++) {
      var phase = (t / 70 + i * 1.7) % 9;
      if (phase > 6.4) continue;                      // контейнер «выключен»
      var life = Math.min(phase / 0.6, 1) * Math.min((6.4 - phase) / 0.6, 1);
      var h = (26 + (i % 3) * 16) * life;
      var x = m + i * bw + 6, bwi = bw - 12;
      ctx.fillStyle = 'rgba(' + INK + ',' + (0.05 + 0.05 * life) + ')';
      ctx.fillRect(x, base - h, bwi, h);
      ctx.strokeStyle = (i === 3 ? 'rgba(' + RED + ',' : 'rgba(' + INK + ',') + (0.55 * life) + ')';
      ctx.lineWidth = 1; ctx.strokeRect(x, base - h, bwi, h);
    }
  }

  /* Слои нейросети: сигнал идёт слева направо и подсвечивает слой за слоем. */
  function layers(ctx, W, H, t) {
    var cols = [3, 5, 5, 2], m = 30, w = W - m * 2, pts = [];
    cols.forEach(function (cnt, c) {
      for (var i = 0; i < cnt; i++) pts.push({
        c: c, x: m + (w / (cols.length - 1)) * c,
        y: H / 2 + (i - (cnt - 1) / 2) * Math.min(34, (H - 70) / Math.max(cnt - 1, 1)),
      });
    });
    var head = (t / 90) % (cols.length + 1.4);
    ctx.lineWidth = 1;
    pts.forEach(function (a) {
      pts.forEach(function (b) {
        if (b.c !== a.c + 1) return;
        var lit = Math.max(0, 1 - Math.abs(head - a.c - 0.5) * 1.6);
        ctx.strokeStyle = lit > 0.05 ? 'rgba(' + RED + ',' + (0.5 * lit) + ')'
                                     : 'rgba(' + INK + ',.1)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
    });
    pts.forEach(function (p) {
      var lit = Math.max(0, 1 - Math.abs(head - p.c) * 1.6);
      ctx.fillStyle = lit > 0.05 ? 'rgba(' + RED + ',' + (0.35 + 0.6 * lit) + ')'
                                 : 'rgba(' + INK + ',.32)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.4 + 2.2 * lit, 0, 6.2832); ctx.fill();
    });
  }

  /* Сейсморазведка: волна от источника на поверхности отражается от границ
     пластов и возвращается к приёмникам — так и «просвечивают» недра. */
  function seismic(ctx, W, H, t) {
    var m = 20, top = m + 16, w = W - m * 2, srcX = m + w * 0.22;
    var beds = [0.34, 0.56, 0.78];
    ctx.lineWidth = 1;
    beds.forEach(function (b, i) {
      var y = top + (H - top - m) * b;
      ctx.strokeStyle = 'rgba(' + INK + ',' + (0.22 - i * 0.04) + ')';
      ctx.beginPath();
      for (var x = 0; x <= w; x += 6) ctx.lineTo(m + x, y + Math.sin(x / 70 + i) * 5);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(' + INK + ',.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(m, top); ctx.lineTo(m + w, top); ctx.stroke();
    for (var k = 0; k < 3; k++) {                     // расходящиеся фронты
      var r = ((t / 2.6) + k * 46) % 138;
      ctx.strokeStyle = 'rgba(' + RED + ',' + (0.5 * (1 - r / 138)) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(srcX, top, r, 0.12, Math.PI - 0.12); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(' + RED + ',.9)';
    ctx.beginPath(); ctx.arc(srcX, top, 4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(' + INK + ',.45)';
    for (var g = 1; g <= 6; g++) {                    // приёмники
      ctx.fillRect(m + w * (0.3 + g * 0.1) - 2, top - 6, 4, 6);
    }
  }

  /* Интерфейс «мозг — компьютер»: несколько каналов записи, в одном
     проскакивает всплеск — его и превращают в команду. */
  function bci(ctx, W, H, t) {
    var m = 24, w = W - m * 2, rows = 4, gap = (H - m * 2) / rows;
    var burst = (t / 150) % 1, ch = Math.floor((t / 150) % rows);
    for (var r = 0; r < rows; r++) {
      var y0 = m + gap * (r + 0.5);
      ctx.strokeStyle = r === ch ? 'rgba(' + RED + ',.8)' : 'rgba(' + INK + ',.34)';
      ctx.lineWidth = r === ch ? 1.5 : 1;
      ctx.beginPath();
      for (var i = 0; i <= w; i++) {
        var u = i / w;
        var noise = Math.sin(u * 44 + r * 3.1 + t / 26) * 3
                  + Math.sin(u * 17 - r * 2.2 + t / 40) * 2.4;
        var spike = (r === ch)
          ? Math.exp(-Math.pow((u - burst) * 22, 2)) * gap * 0.42 : 0;
        var y = y0 + noise - spike;
        i ? ctx.lineTo(m + i, y) : ctx.moveTo(m + i, y);
      }
      ctx.stroke();
    }
  }

  /* Поиск заимствований: два документа, совпавшие фрагменты соединены. */
  function matching(ctx, W, H, t) {
    var m = 24, colW = (W - m * 2) * 0.3, right = W - m - colW;
    var rows = 9, gap = (H - m * 2) / rows;
    var hit = Math.floor((t / 110) % rows);
    for (var i = 0; i < rows; i++) {
      var y = m + gap * i + gap * 0.3;
      var lw = colW * (0.55 + ((i * 37) % 45) / 100);
      var rw = colW * (0.5 + ((i * 53) % 48) / 100);
      var on = i === hit;
      ctx.fillStyle = on ? 'rgba(' + RED + ',.75)' : 'rgba(' + INK + ',.17)';
      ctx.fillRect(m, y, lw, 5);
      ctx.fillRect(right, y, rw, 5);
      if (on) {
        ctx.strokeStyle = 'rgba(' + RED + ',.45)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(m + lw, y + 2.5); ctx.lineTo(right, y + 2.5); ctx.stroke();
      }
    }
  }

  /* Циклоида: точка на катящемся круге вычерчивает кривую — классический
     сюжет «Математических этюдов». */
  function cycloid(ctx, W, H, t) {
    var m = 26, base = H - m - 22, R = Math.min(34, (H - m * 2) / 3.2);
    var span = W - m * 2 - R * 2, prog = (t / 260) % 1;
    var cx = m + R + span * prog, a = (span * prog) / R;
    ctx.strokeStyle = 'rgba(' + INK + ',.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(m, base); ctx.lineTo(W - m, base); ctx.stroke();
    ctx.strokeStyle = 'rgba(' + RED + ',.8)'; ctx.lineWidth = 1.6;   // сама кривая
    ctx.beginPath();
    for (var i = 0; i <= 200; i++) {
      var u = (i / 200) * prog, ang = (span * u) / R;
      var x = m + R + span * u - R * Math.sin(ang), y = base - R + R * Math.cos(ang);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + INK + ',.35)'; ctx.lineWidth = 1.2;  // круг
    ctx.beginPath(); ctx.arc(cx, base - R, R, 0, 6.2832); ctx.stroke();
    var px = cx - R * Math.sin(a), py = base - R + R * Math.cos(a);
    ctx.strokeStyle = 'rgba(' + INK + ',.25)';
    ctx.beginPath(); ctx.moveTo(cx, base - R); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = 'rgba(' + RED + ',1)';
    ctx.beginPath(); ctx.arc(px, py, 4, 0, 6.2832); ctx.fill();
  }

  /* Компьютерное зрение: рамка обходит кадр и «захватывает» объект. */
  function vision(ctx, W, H, t) {
    var m = 22, w = W - m * 2, h = H - m * 2, step = 22;
    ctx.strokeStyle = 'rgba(' + INK + ',.08)'; ctx.lineWidth = 1;
    for (var x = m; x <= m + w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, m); ctx.lineTo(x, m + h); ctx.stroke();
    }
    for (var y = m; y <= m + h; y += step) {
      ctx.beginPath(); ctx.moveTo(m, y); ctx.lineTo(m + w, y); ctx.stroke();
    }
    var ox = m + w * 0.54, oy = m + h * 0.46, ow = w * 0.3, oh = h * 0.42;
    ctx.fillStyle = 'rgba(' + INK + ',.13)';
    ctx.beginPath(); ctx.ellipse(ox, oy, ow / 2, oh / 2, 0, 0, 6.2832); ctx.fill();
    var p = (t / 150) % 2, lock = Math.min(Math.max(p - 1, 0) * 3, 1);
    var bx = m + (ox - ow / 2 - m) * Math.min(p, 1), by = m + (oy - oh / 2 - m) * Math.min(p, 1);
    var bw = m + w - bx - (m + w - ox - ow / 2) * Math.min(p, 1);
    var bh = m + h - by - (m + h - oy - oh / 2) * Math.min(p, 1);
    ctx.strokeStyle = 'rgba(' + RED + ',' + (0.45 + 0.5 * lock) + ')';
    ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);
    [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]].forEach(function (c) {
      ctx.fillStyle = 'rgba(' + RED + ',' + (0.5 + 0.5 * lock) + ')';
      ctx.fillRect(c[0] - 2.5, c[1] - 2.5, 5, 5);
    });
  }

  /* Оптимальный транспорт: слева — исходное распределение, справа — целевое.
     Точки едут по своим маршрутам и нигде не пересекаются: это и есть
     признак оптимального плана — дешевле переставить, чем перекрещивать. */
  function transport(ctx, W, H, t) {
    var m = 24, n = 13, x0 = m + 12, x1 = W - m - 12, cy = H / 2;
    var span = H - m * 2, p = (1 - Math.cos(t / 80)) / 2;
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n - 0.5;
      var ys = cy + u * span * 0.92 + Math.sin(u * 11) * 4;
      var yt = cy + Math.tan(u * 2.1) * span * 0.16;
      var xs = x0 + Math.cos(u * 6) * 7, xt = x1 - Math.sin(u * 5) * 7;
      ctx.strokeStyle = 'rgba(' + INK + ',.13)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xs, ys); ctx.lineTo(xt, yt); ctx.stroke();
      ctx.fillStyle = 'rgba(' + INK + ',.22)';
      ctx.beginPath(); ctx.arc(xs, ys, 2.6, 0, 6.284); ctx.fill();
      ctx.beginPath(); ctx.arc(xt, yt, 2.6, 0, 6.284); ctx.fill();
      var q = Math.max(0, Math.min(1, p * 1.6 - Math.abs(u) * 0.5));
      ctx.fillStyle = 'rgba(' + RED + ',' + (0.32 + 0.5 * Math.sin(q * Math.PI)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(xs + (xt - xs) * q, ys + (yt - ys) * q, 3.4, 0, 6.284); ctx.fill();
    }
  }

  /* Цифровой двойник пациента: слева каналы измерений одного человека,
     справа модель, которая бьётся с ним в такт. Пунктир — это не человек,
     а его расчётная копия. */
  function twin(ctx, W, H, t) {
    var m = 20, mid = W * 0.56, cx = (mid + W - m) / 2, cy = H / 2;
    var beat = 0, n = 3;
    for (var k = 0; k < n; k++) {
      var y = m + (H - m * 2) * (k + 0.5) / n, first = true;
      ctx.strokeStyle = 'rgba(' + INK + ',.32)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var x = m; x < mid - 30; x += 2) {
        var p = (x - m) / 21 + t / 24 - k * 1.7;
        var w = Math.sin(p) * 3.4 + Math.sin(p * 2.6) * 1.8;
        var s = ((p % 6.283) + 6.283) % 6.283 - 3.14;
        w += Math.exp(-s * s * 5) * (9 - k * 1.6);
        if (first) { ctx.moveTo(x, y - w); first = false; } else ctx.lineTo(x, y - w);
        if (x >= mid - 32) beat += w;
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(' + INK + ',.14)';
      ctx.beginPath(); ctx.moveTo(mid - 26, y); ctx.lineTo(mid - 6, cy); ctx.stroke();
    }
    var r = Math.min(W - mid, H) * 0.3 + beat * 0.5;
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(' + RED + ',.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(6, r), 0, 6.284); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(' + RED + ',.22)';
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, r * 0.52), 0, 6.284); ctx.stroke();
    ctx.fillStyle = 'rgba(' + RED + ',.9)';
    ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.284); ctx.fill();
  }

  window.__figs2 = { containers: containers, layers: layers, seismic: seismic,
                     bci: bci, matching: matching, cycloid: cycloid, vision: vision,
                     transport: transport, twin: twin };
})();

/* Регистрация всех схем — после того, как объявлены оба набора. */
(function () {
  var kinds = Object.assign({}, window.__figs1, window.__figs2);
  [].forEach.call(document.querySelectorAll('canvas[data-fig]'), function (cv) {
    var fn = kinds[cv.getAttribute('data-fig')];
    if (fn) window.__figSetup(cv, fn);
  });
})();

/* Книга, которую можно листать. Страницы уже лежат в разметке стопкой;
   листание — это класс на нужных листах и порядок наложения, чтобы
   перевёрнутые не перекрывали лежащие сверху. Работает с клавиатуры
   стрелками, состояние объявляется вслух. Без JS видна обложка. */
(function () {
  var box = document.querySelector('.book3d');
  if (!box) return;
  var leaves = [].slice.call(box.querySelectorAll('.leaf'))
                 .sort(function (a, b) { return a.dataset.leaf - b.dataset.leaf; });
  var prev = box.querySelector('[data-book-prev]');
  var next = box.querySelector('[data-book-next]');
  var state = box.querySelector('.b-state');
  var at = 0;                                        // сколько листов перевёрнуто

  function render() {
    leaves.forEach(function (leaf, i) {
      if (i < at) leaf.setAttribute('data-flipped', '');
      else leaf.removeAttribute('data-flipped');
      // Перевёрнутые уходят вниз стопки, неперевёрнутые — наверх
      leaf.style.zIndex = i < at ? i : leaves.length - i;
    });
    prev.disabled = at === 0;
    next.disabled = at === leaves.length;
    var t = box.querySelector('.leaf[data-leaf="' + at + '"] .face.front h3');
    state.textContent = at === 0 ? 'Обложка'
      : at === leaves.length ? 'Дальше — в оглавлении'
      : 'Глава ' + at + (t ? ' · ' + t.textContent.trim().slice(0, 26) : '');
  }

  next.addEventListener('click', function () { if (at < leaves.length) { at++; render(); } });
  prev.addEventListener('click', function () { if (at > 0) { at--; render(); } });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { next.click(); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { prev.click(); e.preventDefault(); }
  });
  render();
})();

/* Галерея героев. Карточки и ссылки на выпуски доступны и без JS.
   Фильтры и порядок сохраняются в адресе для закладок и возврата назад. */
(function () {
  var list = document.getElementById('glist');
  if (!list) return;

  var rows = Array.from(list.querySelectorAll('.gn'));
  var search = document.getElementById('gq');
  var count = document.getElementById('gcount');
  var alpha = document.getElementById('galpha');
  var empty = document.getElementById('gempty');
  var reset = document.getElementById('greset');
  var sort = document.getElementById('gsort');
  var filters = document.querySelectorAll('[data-gf]');
  var state;

  function setOrder() {
    // У некоторых гостей два интервью. При выборе первого сезона важен его номер.
    function rank(row) {
      return (state.seasons.includes('1') && !state.seasons.includes('3') && row.dataset.first) || row.dataset.ord;
    }
    var sorted = rows.slice().sort(function (a, b) {
      return state.sort === 'fam'
        ? a.dataset.fam.localeCompare(b.dataset.fam, 'ru')
        : rank(b) - rank(a);
    });
    sorted.forEach(function (row, index) {
      if (list.children[index] !== row) list.insertBefore(row, list.children[index]);
    });
  }

  function display(mode) {
    var shown = 0;
    var words = searchText(search.value.trim()).split(' ').filter(Boolean);
    var filtered = words.length || state.seasons.length || state.book;
    rows.forEach(function (row) {
      var data = row.dataset;
      var matchesSeason = !state.seasons.length || data.s.split(',').some(function (s) {
        return state.seasons.includes(s);
      });
      var hay = searchText(data.q);
      row.hidden = !matchesSeason || (state.book && data.ch !== '1') ||
        !words.every(function (word) { return hay.includes(word); });
      if (!row.hidden) shown++;
      if (data.first) {
        var first = state.seasons.includes('1') && !state.seasons.includes('3');
        var main = row.querySelector('.portrait-main');
        var name = row.querySelector('h2').textContent;
        main.hash = first ? 'pervyy-vypusk' : 'novyy-vypusk';
        main.setAttribute('aria-label', name + (first ? ', 1 сезон' : ', 3 сезон'));
      }
    });
    count.textContent = filtered ? 'Найдено ' + shown + ' из ' + rows.length :
      shown + ' ' + plural(shown, 'герой', 'героя', 'героев');
    empty.hidden = shown > 0;
    alpha.hidden = !!filtered || state.sort !== 'fam';
    reset.hidden = !filtered;
    sort.value = state.sort;
    filters.forEach(function (button) {
      var key = button.dataset.gf;
      var on = key === 'ch' ? state.book : key === 'all' ? !state.seasons.length : state.seasons.includes(key.slice(1));
      button.setAttribute('aria-pressed', String(on));
    });
    if (!mode) return;
    var url = new URL(location.href);
    ['q', 'sezon', 'kniga', 'sort'].forEach(function (key) { url.searchParams.delete(key); });
    if (words.length) url.searchParams.set('q', search.value.trim());
    if (state.seasons.length) url.searchParams.set('sezon', state.seasons.join(','));
    if (state.book) url.searchParams.set('kniga', '1');
    if (state.sort === 'fam') url.searchParams.set('sort', 'fam');
    url.hash = '';
    if (url.href !== location.href) history[mode + 'State'](null, '', url.href);
  }

  filters.forEach(function (button) {
    button.addEventListener('click', function () {
      var key = button.dataset.gf;
      if (key === 'ch') state.book = !state.book;
      else if (key === 'all') state.seasons = [];
      else {
        var s = key.slice(1);
        var index = state.seasons.indexOf(s);
        if (index >= 0) state.seasons.splice(index, 1);
        else state.seasons.push(s);
        if (state.seasons.length === 3) state.seasons = [];
      }
      setOrder();
      display('push');
    });
  });
  sort.addEventListener('change', function () {
    state.sort = sort.value;
    setOrder();
    display('push');
  });
  search.addEventListener('input', function () { display('replace'); });
  reset.addEventListener('click', function () {
    state.seasons = [];
    state.book = false;
    search.value = '';
    setOrder();
    display('push');
    search.focus({preventScroll:true});
  });
  function fromUrl() {
    var p = new URLSearchParams(location.search);
    var letter = location.hash.startsWith('#l-');
    state = {
      seasons: ['1', '2', '3'].filter(function (s) { return (p.get('sezon') || '').split(',').includes(s); }),
      book: p.get('kniga') === '1',
      sort: letter || p.get('sort') === 'fam' ? 'fam' : 'ord'
    };
    search.value = p.get('q') || '';
    setOrder();
    display();
  }
  window.addEventListener('popstate', fromUrl);
  // Safari может очистить поле с autocomplete="off" после pageshow.
  // Восстанавливаем фильтры из адреса, когда браузер закончил возврат.
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) requestAnimationFrame(fromUrl);
  });
  fromUrl();
})();

/* Измерение ключевых действий без персональных данных. Идентификаторы должны
   быть заведены как JavaScript-события в Яндекс Метрике с теми же именами. */
(function () {
  var counter = 111842396;
  if (window.__ppKeyActionsV2) return;
  window.__ppKeyActionsV2 = true;
  var playedBackgrounds = new WeakSet();
  var openedPlayers = new WeakSet();
  var episodePlatforms = /(^|\.)(vk\.com|vk\.ru|vkvideo\.ru|youtube\.com|youtu\.be|rutube\.ru|podster\.fm|music\.yandex\.ru|podcasts\.apple\.com)$/;

  function send(goal, target, provider, extra) {
    if (!goal || typeof window.ym !== 'function') return false;
    var params = Object.assign({ page: location.pathname }, extra);
    if (target) params.destination = target;
    if (provider) params.provider = provider;
    try {
      window.ym(counter, 'reachGoal', goal, params);
      return true;
    } catch (e) {
      // Ошибка аналитики не должна мешать ссылкам и плееру.
      return false;
    }
  }

  function placement(link) {
    if (link.closest('footer')) return 'footer';
    if (link.closest('.studio-actions, .studio-watch')) return 'hero';
    if (link.closest('.studio-shelf')) return 'latest';
    if (link.closest('#gq-out')) return 'search';
    if (link.closest('#list')) return 'catalog';
    if (link.closest('.ep-hero')) return 'episode';
    return 'content';
  }

  function goalForLink(link) {
    if (link.hasAttribute('data-time')) return null;
    var url;
    try { url = new URL(link.href, location.href); } catch (e) { return null; }

    if (url.hostname === 't.me' || url.hostname === 'telegram.me') {
      return ['telegram_click', url.hostname];
    }
    if (url.origin !== location.origin && episodePlatforms.test(url.hostname)) {
      var provider = /(^|\.)vk(video)?\.(ru|com)$/.test(url.hostname) ? 'vk'
                   : /(^|\.)rutube\.ru$/.test(url.hostname) ? 'rutube'
                   : /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname) ? 'youtube' : 'audio';
      if (/^\/(?:playlist|plst)(?:\/|$)/.test(url.pathname)) {
        return ['playlist_open', url.hostname, provider];
      }
      var episode = provider === 'vk' ? /^\/video-?\d+_\d+/.test(url.pathname)
                  : provider === 'rutube' ? /^\/video\/[a-f0-9]+/.test(url.pathname)
                  : provider === 'youtube' ? (url.hostname === 'youtu.be' ? url.pathname.length > 1
                      : url.pathname === '/watch' && url.searchParams.has('v'))
                  : /\/(?:track|episode)\/\d+/.test(url.pathname) || url.searchParams.has('i');
      return episode ? ['watch_episode', url.hostname, provider] : null;
    }
    if (url.origin !== location.origin) return null;

    var path = url.pathname.replace(/\/{2,}/g, '/');
    if (/^\/s-chego-nachat\/?$/.test(path)) return ['start_route', path];
    if (/^\/vypuski\/[^/]+(?:\/sezon-1)?\/?$/.test(path)) {
      var anchor = /^#(pervyy|novyy)-vypusk$/.test(url.hash) ? url.hash : '';
      return ['episode_open', path + anchor];
    }
    if (/^\/kniga\/[^/]+\/?$/.test(path)) return ['chapter_open', path];
    if (/^\/partneram\/?$/.test(path)) return ['partner_open', path];
    if (/^\/stat-geroem\/?$/.test(path)) return ['hero_apply', path];
    if (/^\/aleksandr-ermolchev\/?$/.test(path)) return ['author_open', path];
    if (/^\/(media-kit|vystupleniya)\/?$/.test(path)) return ['media_kit_open', path];
    return null;
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    var match = goalForLink(link);
    if (match) {
      var extra = {};
      if (['episode_open','playlist_open','watch_episode'].includes(match[0])) {
        extra.placement = placement(link);
        var ep = link.closest('.ep-hero');
        if (ep && /^(pervyy|novyy)-vypusk$/.test(ep.id)) extra.interview = ep.id;
      }
      send(match[0], match[1], match[2], extra);
    }
  }, true);

  document.addEventListener('play', function (event) {
    var video = event.target;
    // Фоновый ролик — не просмотр выпуска. Повтор после паузы не считаем заново.
    if (!video || video.tagName !== 'VIDEO' || video.id !== 'reel') return;
    if (!playedBackgrounds.has(video) && send('background_video_play')) {
      playedBackgrounds.add(video);
    }
  }, true);

  document.addEventListener('pp:promo-start', function (event) {
    var video = event.target;
    if (video.id !== 'studio-promo' || !event.detail) return;
    var info = {
      promo: video.dataset.promo === 'season3' ? 'season3' : 'intro',
      mode: event.detail.mode === 'manual' ? 'manual' : 'auto',
      muted: video.muted
    };
    if (!playedBackgrounds.has(video) && send('background_video_play', null, null, info)) {
      playedBackgrounds.add(video);
    }
    if (event.detail.changed) send('promo_change', null, null, info);
  });

  document.addEventListener('pp:promo-sound', function (event) {
    if (event.target.id !== 'studio-promo' || event.target.muted) return;
    send('promo_sound_on', null, null, { promo: event.target.dataset.promo === 'season3' ? 'season3' : 'intro' });
  });

  document.addEventListener('pp:episode-player-open', function (event) {
    var box = event.target;
    var provider = event.detail && event.detail.provider;
    if (['vk', 'rutube', 'youtube'].indexOf(provider) === -1) return;
    if (!box || !box.matches || !box.matches('.yt') || !box.querySelector('iframe')) return;
    // Это открытие плеера по клику, НЕ подтверждённое воспроизведение или досмотр.
    var ep = box.closest('.ep-hero');
    var extra = {};
    if (ep && /^(pervyy|novyy)-vypusk$/.test(ep.id)) extra.interview = ep.id;
    if (!openedPlayers.has(box) && send('episode_player_open', null, provider, extra)) {
      openedPlayers.add(box);
    }
  });
})();

/* Лента свежих выпусков на главной: стрелки листают её на одну карточку
   и показывают позицию. Прокрутка пальцем и колесом работает без скрипта —
   стрелки нужны только мыши без горизонтального колеса. */
(function () {
  var track = document.querySelector('[data-rail-track]');
  if (!track) return;
  var nav = document.querySelector('.rail-nav');
  var pos = nav && nav.querySelector('[data-rail-pos]');
  var prev = nav && nav.querySelector('[data-rail="prev"]');
  var next = nav && nav.querySelector('[data-rail="next"]');

  function step() {
    var card = track.firstElementChild;
    if (!card) return track.clientWidth;
    /* ширина карточки вместе с зазором до соседней */
    var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return card.getBoundingClientRect().width + gap;
  }

  function sync() {
    var max = track.scrollWidth - track.clientWidth;
    var left = track.scrollLeft;
    if (prev) prev.disabled = left < 4;
    if (next) next.disabled = left > max - 4;
    if (pos) {
      var total = track.children.length;
      var visible = Math.max(1, Math.floor(track.clientWidth / step()));
      var first = Math.min(total, Math.round(left / step()) + 1);
      var last = Math.min(total, first + visible - 1);
      /* У правого края последняя карточка видна целиком — считаем от конца,
         иначе счётчик застревает на «3–5 / 6», когда шестая уже на экране. */
      if (left >= max - 4) { last = total; first = Math.max(1, total - visible + 1); }
      pos.textContent = first === last
        ? '[ ' + first + ' / ' + total + ' ]'
        : '[ ' + first + '\u2013' + last + ' / ' + total + ' ]';
    }
  }

  /* Плавная программная прокрутка (scrollBy с behavior:'smooth', равно как и
     scroll-behavior в стилях) на этом контейнере в части движков молча не
     срабатывает — лента остаётся на месте. Двигаем scrollLeft напрямую:
     карточка встаёт на место сразу, доводку делает scroll-snap. */
  function shift(dir) {
    track.scrollLeft += dir * step();
    /* snap доводит позицию асинхронно: сверяемся по ходу и после остановки */
    setTimeout(sync, 400);
    setTimeout(sync, 900);
  }

  if (prev) prev.addEventListener('click', function () { shift(-1); });
  if (next) next.addEventListener('click', function () { shift(1); });
  track.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  sync();
})();

/* Остановка бегущей строки. Состояние живёт на контейнере, анимацию гасит CSS. */
(function () {
  var ticker = document.querySelector('.ticker');
  var btn = ticker && ticker.querySelector('.ticker-stop');
  if (!btn) return;
  btn.addEventListener('click', function () {
    var paused = ticker.hasAttribute('data-paused');
    if (paused) ticker.removeAttribute('data-paused');
    else ticker.setAttribute('data-paused', '');
    btn.setAttribute('aria-pressed', paused ? 'false' : 'true');
    btn.textContent = paused ? 'Остановить строку' : 'Запустить строку';
  });
})();
