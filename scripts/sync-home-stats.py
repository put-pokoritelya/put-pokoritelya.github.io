"""Synchronize homepage counters with the public catalog, index and book."""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOME = ROOT / "index.html"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def list_items(source, tag, class_name):
    opening = rf'<{tag} class="{class_name}"[^>]*>'
    return re.findall(opening + rf"(.*?)</{tag}>", source, re.S)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Update the homepage")
    args = parser.parse_args()

    episodes = list_items(read("vypuski/index.html"), "li", "card")
    heroes = list_items(read("geroi/index.html"), "li", "gn")
    platforms = re.findall(r'<button[^>]+data-plat="([^"]+)"', read("vypuski/index.html"))
    chapter_lists = list_items(read("kniga/index.html"), "ul", "ch-list")
    chapter_paths = [
        slug
        for contents in chapter_lists
        for slug in re.findall(r'<li>\s*<a href="([a-z0-9-]+)/"', contents)
    ]
    quotes = list_items(read("citaty/index.html"), "li", "q-card")
    takeaways = sum(
        len(re.findall(r"<li\b", block))
        for slug in chapter_paths
        for block in list_items(read(f"kniga/{slug}/index.html"), "ul", "takeaways")
    )

    counts = {
        "выпусков": len(episodes),
        "героев": len(heroes),
        "платформы": len(set(platforms)),
        "главы книги": len(set(chapter_paths)),
        "цитат в главах": len(quotes),
        "тезисов «Возьми с собой»": takeaways,
    }
    page = HOME.read_text(encoding="utf-8")
    updated = page
    for label, count in counts.items():
        if not count:
            raise SystemExit(f"Empty source for {label}")
        pattern = rf"(<dt>{re.escape(label)}</dt><dd>)\d+(</dd>)"
        updated, matches = re.subn(pattern, rf"\g<1>{count}\2", updated)
        if matches != 1:
            raise SystemExit(f"Expected one counter for {label}, found {matches}")

    if args.write:
        HOME.write_text(updated, encoding="utf-8")
    elif updated != page:
        raise SystemExit("Homepage counters differ from catalog data. Run with --write.")
    print(" · ".join(f"{count} {label}" for label, count in counts.items()))


if __name__ == "__main__":
    main()
