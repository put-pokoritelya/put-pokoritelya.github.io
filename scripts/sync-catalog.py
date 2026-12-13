"""Reconcile catalog durations, episode search results and published counts.
Run without flags before release. Use --write to regenerate stale fields.
"""
import argparse
from collections import Counter
import html
import json
import re
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def field(source, pattern):
    match = re.search(pattern, source, re.S)
    if not match:
        raise ValueError(f"Missing {pattern!r} in {source[:80]}")
    return html.unescape(match[1]).strip()


def episode_seconds(url):
    if not re.fullmatch(r"vypuski/[\w-]+/(?:sezon-1/|#novyy-vypusk)?", url):
        raise ValueError(url)
    path, _, anchor = url.partition("#")
    if path.endswith("/sezon-1/"):
        if "../#pervyy-vypusk" not in read(path + "index.html"):
            raise ValueError(f"Check season redirect for {url}")
        path, anchor = path[:-len("sezon-1/")], "pervyy-vypusk"
    page = read(path + "index.html")
    if anchor:
        page = page.split(f'id="{anchor}"', 1)[1]
        page = re.split('id="(?:pervyy|novyy)-vypusk"', page)[0]
    values = re.findall(r'class="wrap moments" data-length="(\d+)"', page)
    if len(values) != 1 or int(values[0]) <= 0:
        raise ValueError(f"Ambiguous duration for {url}")
    return int(values[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check without writing (default)")
    mode.add_argument("--write", action="store_true")
    args = parser.parse_args()
    index = json.loads(read("poisk/index.json"))
    previous = {r["u"]: r for r in index if r["k"] == "выпуск"}
    others = [r for r in index if r["k"] != "выпуск"]
    shelf = field(read("index.html"), r'<ul class="studio-list"[^>]*>(.*?)</ul>')
    titles = dict(re.findall(r'<a href="([^"]+)">[^<]*<img[^>]+>\s*<span><small>[^<]+</small><strong>([^<]+)</strong>', shelf))
    episodes = {}
    durations = {}
    organizations = Counter()

    def update_card(match):
        card = match[0]
        url = urljoin("vypuski/", field(card, 'href="([^"]+)"'))
        if url in episodes:
            raise ValueError(f"Duplicate episode {url}")
        seconds = episode_seconds(url)
        organizations.update(set(filter(None, field(card, 'data-orgs="([^"]*)"').split("|"))))
        durations[url] = seconds
        minutes = (seconds + 30) // 60
        card, n = re.subn(r'data-min="\d*"(?: data-seconds="\d+")?',
                          f'data-min="{minutes}" data-seconds="{seconds}"', card)
        if n != 1:
            raise ValueError(url)
        duration = f'<span title="RUTUBE · {seconds // 60}:{seconds % 60:02}">{minutes} мин</span>'
        card = re.sub(r'<span(?: title="RUTUBE · [0-9:]+")?>\d+\s*мин\.?</span>', '', card)
        card, n = re.subn(r'(<span class="tags">(?:<span>[^<]*\d{4}</span>)?)',
                          lambda m: m[1] + duration, card)
        if n != 1:
            raise ValueError(url)
        number = field(card, '<span class="no">(.*?)</span>').capitalize()
        season = field(number, r'Сезон (\d+)')
        card = re.sub(r'(<li class="card")(?: data-season="\d+")?', rf'\1 data-season="{season}"', card)
        name = field(card, '<h3>(.*?)</h3>')
        role = field(card, '<span class="role">(.*?)</span>') if 'class="role"' in card else ""
        old = previous.get(url, {})
        if not old and url.endswith("/sezon-1/"):
            old = previous.get(url[:-len("sezon-1/")], {})
        title = name + " — " + titles[url] if url in titles else old.get("t", name)
        keywords = field(card, 'data-search="([^"]*)"')
        extra = old.get("x", "")
        for term in (keywords, field(card, 'data-topics="([^"]*)"').replace(",", " ")):
            if term.casefold() not in extra.casefold():
                extra = (extra + " " + term).strip()
        episodes[url] = dict(t=title, s=" · ".join(filter(None, (number, role))),
                             u=url, k="выпуск", x=extra)
        attr = html.escape(titles.get(url, ""), quote=True)
        return re.sub(r'(data-search="[^"]*")(?: data-title="[^"]*")?',
                      lambda m: m[1] + (f' data-title="{attr}"' if attr else ''), card)

    catalog, n = re.subn(r'<li class="card".*?</li>', update_card, read("vypuski/index.html"), flags=re.S)
    if not n or n != read("vypuski/index.html").count('<li class="card"') or not titles or len(titles) != shelf.count('<li') or set(titles) - episodes.keys():
        raise ValueError("Check catalog markup and links from the homepage")
    options = ['<option value="">Любая</option>']
    for org in sorted(organizations, key=lambda k: (-organizations[k], k)):
        label = html.escape(org)
        options.append(f'<option value="{label}">{label} ({organizations[org]})</option>')
    catalog, selectors = re.subn(r'(<select class="sort" id="org">).*?</select>',
                                lambda m: m[1] + "\n    " + "\n    ".join(options) + "\n  </select>",
                                catalog, flags=re.S)
    if selectors != 1 or not organizations:
        raise ValueError("Check organization filter")
    for url in previous.keys() - episodes.keys():
        if url + 'sezon-1/' not in episodes:
            raise ValueError(f"Unmatched episode in search: {url}")
    rows = list(episodes.values()) + others
    quotes = read("citaty/index.html")
    count = quotes.count('<li class="q-card"')
    if not count or count != sum(r["k"] == "цитата" for r in others):
        raise ValueError("Quotes differ from search index")
    quotes, qn = re.subn(r'\d+ (?:формулировок|цитат) из ', f'{count} цитат из ', quotes)
    search, sn = re.subn(r'«Возьми с собой» — \d+ запис(?:и|ей|ь)\.',
                         f'«Возьми с собой». Всего записей — {len(rows)}.', read("poisk/index.html"))
    if not sn:
        search, sn = re.subn(r'Всего записей — \d+\.', f'Всего записей — {len(rows)}.', search)
    if sn != 1 or qn < 1:
        raise ValueError("Check search and quote counter labels")
    files = {"vypuski/index.html": catalog, "poisk/index.html": search, "citaty/index.html": quotes,
             "poisk/index.json": json.dumps(rows, ensure_ascii=False, separators=(",", ":"))}
    # VideoObject describes the separate YouTube upload and keeps its own duration.
    for slug in sorted({url.split("/")[1] for url in episodes}):
        base = f"vypuski/{slug}/"
        path = base + "index.html"
        page = read(path)
        keys = [base] if base in durations else [base + "#novyy-vypusk", base + "sezon-1/"]
        headers = re.findall(r'<p class="ep-meta">([^<]+)</p>', page)
        if len(headers) != len(keys):
            raise ValueError(f"Check interview headers for {base}")
        for key, header in zip(keys, headers):
            if not header.lower().startswith(episodes[key]["s"].split(" · ")[0].lower()):
                raise ValueError(f"Season mismatch for {key}")
            clean = re.sub(r' · \d+\s*мин$', '', header)
            label = f"{clean} · {(durations[key] + 30) // 60} мин"
            page = page.replace(f'<p class="ep-meta">{header}</p>', f'<p class="ep-meta">{label}</p>')
        def related(match):
            card = match[0]
            target = urljoin(path, field(card, 'href="([^"]+)"'))
            if target not in durations:
                return card
            minutes = (durations[target] + 30) // 60
            return re.sub(r'<span>\d+\s*мин</span>', f'<span>{minutes} мин</span>', card)

        files[path] = re.sub(r'<li class="card".*?</li>', related, page, flags=re.S)
    stale = [p for p, content in files.items() if read(p) != content]
    if args.write:
        for path in stale:
            (ROOT / path).write_text(files[path], encoding="utf-8")
    elif stale:
        raise SystemExit("Run sync-catalog.py --write for " + ", ".join(stale))
    print(f"{n} episodes, {len(organizations)} organizations, {len(titles)} featured titles, {count} quotes, {len(rows)} search entries")


if __name__ == "__main__":
    main()
