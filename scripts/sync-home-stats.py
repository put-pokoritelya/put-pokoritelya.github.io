"""Build the homepage selection and counts from published data. Default is read-only."""
import argparse
import html
import re
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
HOME = ROOT / "index.html"
PICK_ORDER = {
    "vypuski/aleksandr-pushnoy/": 0,
    "vypuski/dmitriy-livanov/": 1,
    "vypuski/aleksandr-gasnikov/": 2,
}


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def counted(n, one, few, many):
    if n < 1:
        raise ValueError(f"Missing content for {one}")
    form = many
    if n % 100 not in range(11, 15):
        if n % 10 == 1:
            form = one
        elif n % 10 in (2, 3, 4):
            form = few
    return f"{n} {form}"


def build_stories(cards, heroes):
    current = [
        (urljoin("vypuski/", re.search(r'<a href="([^"]+)"', card)[1]), card)
        for card in cards if 'data-season="3"' in card
    ]
    # Keep the latest episode first and preserve release order after the editorial picks.
    current[1:] = sorted(
        current[1:], key=lambda entry: PICK_ORDER.get(entry[0].partition('#')[0], len(PICK_ORDER))
    )
    portraits = {}
    for item in heroes:
        url = urljoin("geroi/", re.search(r'<a href="([^"]+)"', item)[1]).partition('#')[0]
        portrait = re.search(r'(\.\./assets/responsive/[^,"\s]+-(128|480)\.webp) \2w', item)
        if portrait:
            portraits[url] = urljoin("geroi/", portrait[1])
    stories = []
    seen = set()
    for url, item in current:
        title = re.search(r'data-title="([^"]+)"', item)
        if url in seen or not title or not url.startswith('vypuski/'):
            raise ValueError(f"Check address and title for {url}")
        seen.add(url)
        title = html.escape(html.unescape(title[1]))
        guest = re.search(r'<h3>([^<]+)</h3>', item)[1]
        if not stories:
            minutes = int(re.search(r'data-min="([1-9]\d*)"', item)[1])
            stories.append(f'''<a class="studio-watch" href="{url}">
        <span class="edition-label">Новый выпуск <span aria-hidden="true">/</span> Больше науки</span>
        <strong>{title}</strong>
        <span class="edition-meta"><b>Смотреть · {minutes} мин</b>{guest}</span>
      </a>''')
        else:
            src = portraits.get(url.partition('#')[0])
            if not src or not (ROOT / src).is_file():
                raise ValueError(f"Check portrait for {guest}")
            lazy = ' loading="lazy"' if len(stories) >= 4 else ''
            retina = src.replace('-128.webp', '-192.webp')
            srcset = ''
            if not lazy and retina != src and (ROOT / retina).is_file():
                srcset = f' srcset="{retina} 2x"'
            stories.append(f'''<li><a href="{url}">
            <img src="{src}"{srcset} width="58" height="58" alt=""{lazy}>
            <span><small>{guest}</small><strong>{title}</strong></span>
          </a></li>''')
    if len(stories) < 5:
        raise ValueError("Check third season selection")
    first = '\n          '.join(stories[1:4])
    rest = '\n          '.join(stories[4:])
    shelf = f'''<div class="studio-picks">
        <h2 id="studio-shelf-title">Ещё в третьем сезоне</h2>
        <ul class="studio-list" aria-labelledby="studio-shelf-title">
          {first}
        </ul>
      </div>
      <a class="studio-all" href="vypuski/">Все выпуски <span aria-hidden="true">→</span></a>
      <details class="studio-more">
        <summary><span>Ещё {counted(len(stories)-4, 'выпуск', 'выпуска', 'выпусков')}</span><span>Свернуть</span></summary>
        <ul class="studio-list" aria-label="Другие выпуски третьего сезона">
          {rest}
        </ul>
        <a class="studio-season-link" href="vypuski/?sezon=3">Третий сезон в каталоге →</a>
      </details>'''
    return stories[0], shelf


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Update the homepage")
    args = parser.parse_args()
    cards = re.findall(r'<li class="card".*?</li>', read('vypuski/index.html'), re.S)
    guests = re.findall(r'<li class="gn".*?</li>', read('geroi/index.html'), re.S)
    chapters = set(re.findall(r'<li>\s*<a href="([a-z0-9-]+)/"', '\n'.join(
        re.findall(r'<ul class="ch-list"[^>]*>(.*?)</ul>', read('kniga/index.html'), re.S))))
    quotes = read("citaty/index.html").count('<li class="q-card"')
    labels = {
        'vypuski': counted(len(cards), 'выпуск', 'выпуска', 'выпусков'),
        'geroi': counted(len(guests), 'герой', 'героя', 'героев'),
        'kniga': counted(len(chapters), 'глава', 'главы', 'глав'),
        'citaty': counted(quotes, 'цитата', 'цитаты', 'цитат'),
    }
    totals = []
    for path, label in labels.items():
        n, noun = label.split()
        if path == 'kniga':
            noun += ' книги'
        totals.append(f'<a href="{path}/"><b>{n}</b> {noun}</a>')
    featured, season = build_stories(cards, guests)
    page = read('index.html')
    updated = page
    for name, value in [('featured', featured), ('season', season), ('totals', '\n      '.join(totals))]:
        marker = f'<!-- {name} -->'
        end = f'<!-- /{name} -->'
        if updated.count(marker) != 1 or updated.count(end) != 1:
            raise ValueError(f'Check homepage section {name}')
        updated = updated.split(marker)[0] + marker + '\n      ' + value + '\n      ' + end + updated.split(end)[1]
    updated, n = re.subn(r'<span data-chapters>[^<]*</span>', f'<span data-chapters>{labels["kniga"]}</span>', updated)
    if n != 1:
        raise ValueError('Check chapter count')
    if updated != page:
        if not args.write:
            raise SystemExit("Homepage differs from catalog data. Run with --write.")
        HOME.write_text(updated, encoding='utf-8')
    print(" · ".join(labels.values()))


if __name__ == "__main__":
    main()
