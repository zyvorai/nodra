#!/usr/bin/env python3
# Copyright 2026 Zyvor AI Labs · https://zyvor.dev
# SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0
"""Static checks for the embedded console (web/).

  python3 scripts/check-console-assets.py

SVGs: well-formed, viewBox, <title>, < 40 KB, no scripts or external references,
colours limited to the blue family plus neutrals. HTML/CSS/JS: nothing the server's
CSP (style-src/script-src 'self') would block, no CDN or external font references,
every embedded file is covered by web/embed.go.
"""
import pathlib, re, sys
import xml.etree.ElementTree as ET

WEB = pathlib.Path(__file__).resolve().parent.parent / "web"
SVGNS = "{http://www.w3.org/2000/svg}"
ALLOWED = {"#0071e3", "#cfe4fc", "#e8f1fd", "#ffffff", "#1d1d1f",
           "#2997ff", "#17406b", "#0f2842", "#1c1c1e", "#f5f5f7", "#04121f", "none", "currentcolor"}
errs = []

def err(f, m): errs.append(f"{f}: {m}")

for f in sorted(WEB.glob("art-*.svg")):
    raw = f.read_bytes()
    if len(raw) > 40 * 1024: err(f.name, f"{len(raw)} bytes (limit 40 KB)")
    try: root = ET.fromstring(raw)
    except ET.ParseError as e: err(f.name, f"not well-formed: {e}"); continue
    if root.tag != SVGNS + "svg": err(f.name, "root is not <svg>")
    if not root.get("viewBox"): err(f.name, "missing viewBox")
    if root.find(SVGNS + "title") is None: err(f.name, "missing <title>")
    txt = raw.decode()
    if re.search(r"<script|<image|<foreignObject|\bon\w+=", txt): err(f.name, "script/raster/handler content")
    for m in re.findall(r"(?:href|src)=\"([^\"]*)\"|url\(([^)]*)\)", txt):
        err(f.name, f"external reference {m}")
    if f.name.startswith("art-"):
        for c in set(re.findall(r'(?:fill|stroke)="([^"]+)"', txt)):
            if c.lower() not in ALLOWED: err(f.name, f"colour {c} outside palette")
        mode = "dark" if f.name.endswith("-dark.svg") else "light"
        if not (WEB / f.name.replace(f"-{mode}.svg", f"-{'light' if mode=='dark' else 'dark'}.svg")).exists():
            err(f.name, "missing light/dark counterpart")

html = (WEB / "index.html").read_text()
if re.search(r"\sstyle=\"", html): err("index.html", "inline style attribute (blocked by CSP)")
if re.search(r"\son[a-z]+=\"", html): err("index.html", "inline event handler")
for s in re.findall(r"<script(?![^>]*\bsrc=)[^>]*>", html): err("index.html", f"inline script {s}")
for u in re.findall(r"(?:src|href)=\"(https?://[^\"]+)\"", html):
    if "zyvor.dev" not in u: err("index.html", f"external reference {u}")
for sym in re.findall(r"<symbol\b[^>]*>.*?</symbol>", html, re.S):
    if "viewBox" not in sym or "<title>" not in sym: err("index.html", f"symbol without viewBox/title: {sym[:40]}")
for ref in re.findall(r"/assets/([\w.-]+)", html + (WEB / "app.js").read_text()):
    if not (WEB / ref).exists() and "${" not in ref and not ref.endswith("-"):
        err("web", f"referenced asset missing: {ref}")
for name in ("app.css", "login.css", "app.js", "theme.js"):
    t = (WEB / name).read_text()
    if re.search(r"https?://(?!zyvor\.dev|www\.w3\.org)", re.sub(r"/\*.*?\*/|//[^\n]*", "", t, flags=re.S)) and name.endswith(".css"):
        err(name, "external URL")
    if "@import" in t or "@font-face" in t: err(name, "font/import")
    if name.endswith(".js") and re.search(r"\beval\(|new Function\(|\.setAttribute\('style'|insertAdjacentHTML", t): err(name, "CSP-hostile construct")
embed = (WEB / "embed.go").read_text()
for f in WEB.iterdir():
    if f.suffix in (".html", ".css", ".js", ".svg") and not (f.name in embed or (f.name.startswith("art-") and "art-*.svg" in embed)):
        err(f.name, "not covered by embed.go")

if errs:
    print("\n".join(errs)); sys.exit(1)
print(f"console assets OK ({len(list(WEB.glob('art-*.svg')))} illustrations checked)")
