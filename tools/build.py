#!/usr/bin/env python3
"""Build the static site from the design-canvas page files in src/.

    python3 tools/build.py

Each src/*.dc.html keeps its canvas markup and component logic. This script
moves the <helmet> into <head>, puts the markup in a <template>, swaps canvas
links and image URLs for site ones, wires the sign-up forms to /api/notify,
and writes index.html, setup.html and pit-strategy.html at the repo root.
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
SITE = "https://www.stintracing.app"

PAGES = [
    {
        "src": "StintHome.dc.html", "out": "index.html", "path": "/",
        "title": "Stint · Race car setup logging and pit strategy",
        "desc": "Two apps for racers. Setup keeps a clean record of every car setup and session. Pit Strategy plans your stops, fuel and driver stints. Sign up to hear when they launch.",
        "source": "home",
        "apps": "var a=[];var s=f.querySelector('#sh-setup'),p=f.querySelector('#sh-pit');if(!s||s.checked)a.push('setup');if(!p||p.checked)a.push('pit');return a;",
    },
    {
        "src": "StintSetup.dc.html", "out": "setup.html", "path": "/setup",
        "title": "Stint Setup · Race car setup logger",
        "desc": "Stint Setup replaces the notebooks and spreadsheets race teams use to track car setups. Log setups, session data, weather and driver feedback in one place. Get notified at launch.",
        "source": "setup",
        "apps": "var a=['setup'];var b=f.querySelector('#su-both');if(b&&b.checked)a.push('pit');return a;",
    },
    {
        "src": "StintPitStrategy.dc.html", "out": "pit-strategy.html", "path": "/pit-strategy",
        "title": "Stint Pit Strategy · Plan your pit stops",
        "desc": "Stint Pit Strategy plans fuel, tires and driver stints for endurance races, and re-plans when a caution falls. Get notified at launch.",
        "source": "pit",
        "apps": "var a=['pit'];var b=f.querySelector('#ps-both');if(b&&b.checked)a.push('setup');return a;",
    },
]

LINKS = {
    "StintHome.dc.html": "/",
    "StintSetup.dc.html": "/setup",
    "StintPitStrategy.dc.html": "/pit-strategy",
}
BLOBS = {
    "/_blob/20ff09147df7daa0f710d7c99d5db756": "/brand/stint-logo.svg",
}

SUBMIT = re.compile(r"submit:\s*\(e\)\s*=>\s*\{\s*e\.preventDefault\(\);\s*this\.setState\(\{\s*sent:\s*true\s*\}\);\s*\}")
HONEYPOT = '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
EXTRA_CSS = (
    "<style>"
    ".hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}"
    ".nerr{margin:12px 0 0;font-weight:700;font-size:15px;line-height:1.4}"
    "button[disabled]{opacity:.6;cursor:progress}"
    "</style>"
)


def build(page):
    raw = (SRC / page["src"]).read_text(encoding="utf-8")
    helmet = re.search(r"<helmet>(.*?)</helmet>", raw, re.S).group(1)
    tpl = re.search(r"</helmet>(.*?)</x-dc>", raw, re.S).group(1)
    script = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', raw, re.S).group(1)

    for a, b in LINKS.items():
        tpl = re.sub(r'href="' + re.escape(a), 'href="' + b, tpl)
    for a, b in BLOBS.items():
        tpl = tpl.replace(a, b)
    if "/_blob/" in tpl:
        sys.exit(page["src"] + ": unmapped canvas image " + re.search(r"/_blob/\w+", tpl).group(0))

    n_forms = len(re.findall(r"<form\b", tpl))
    tpl = re.sub(r"(<form\b[^>]*>)", r"\1" + HONEYPOT, tpl)

    new_submit = "submit: (e) => window.stintNotify(e, this, '%s', function (f) { %s })" % (page["source"], page["apps"])
    script, n = SUBMIT.subn(new_submit, script)
    if n != 1 or n_forms != 1:
        sys.exit("%s: expected one form and one submit handler, found %d and %d" % (page["src"], n_forms, n))

    url = SITE + (page["path"] if page["path"] != "/" else "/")
    head = "\n".join([
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>%s</title>" % html.escape(page["title"]),
        '<meta name="description" content="%s">' % html.escape(page["desc"]),
        '<link rel="canonical" href="%s">' % url,
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Stint">',
        '<meta property="og:title" content="%s">' % html.escape(page["title"]),
        '<meta property="og:description" content="%s">' % html.escape(page["desc"]),
        '<meta property="og:url" content="%s">' % url,
        '<meta name="theme-color" content="#E6FF00">',
        '<link rel="icon" href="/brand/stint-icon-black.svg" type="image/svg+xml">',
        helmet.strip(),
        EXTRA_CSS,
    ])
    out = (
        "<!doctype html>\n<html lang=\"en\">\n<head>\n" + head + "\n</head>\n<body>\n"
        "<!-- Built by tools/build.py from src/" + page["src"] + ". Edit the source, then rebuild. -->\n"
        '<div id="dc-root"></div>\n'
        '<template id="dc-template">' + tpl + "</template>\n"
        '<script src="/js/dc.js"></script>\n'
        '<script src="/js/notify.js"></script>\n'
        "<script>\n" + script.strip() + "\nwindow.dcMount(Component, { motion: true });\n</script>\n"
        "</body>\n</html>\n"
    )
    (ROOT / page["out"]).write_text(out, encoding="utf-8")
    print("built", page["out"], len(out), "bytes")


for p in PAGES:
    build(p)
