#!/usr/bin/env python3
# Copyright 2026 Zyvor AI Labs · https://zyvor.dev
# SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0
"""Generate the console's original two-tone blue illustrations (light + dark).

    python3 scripts/gen-console-art.py        # rewrites web/art-*.svg

Output is deterministic. Each file is a standalone SVG with a viewBox, a <title>,
no scripts, no external references and no raster data. The console serves them
from the embedded asset FS and switches light/dark variants in CSS.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "web"

PAL = {
    "light": dict(deep="#0071e3", soft="#cfe4fc", tint="#e8f1fd", surf="#ffffff", ln="#1d1d1f", on="#ffffff"),
    "dark": dict(deep="#2997ff", soft="#17406b", tint="#0f2842", surf="#1c1c1e", ln="#f5f5f7", on="#04121f"),
}


def wrap(title, w, h, body, p):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img">\n'
        f"<title>{title}</title>\n{body}\n</svg>\n"
    )


def cloud(x, y, s, fill):
    # three circles + base bar, scaled by s
    return (
        f'<g fill="{fill}" transform="translate({x} {y}) scale({s})">'
        '<circle cx="30" cy="38" r="20"/><circle cx="62" cy="26" r="26"/><circle cx="96" cy="40" r="18"/>'
        '<rect x="12" y="38" width="100" height="20" rx="10"/></g>'
    )


def cyl(x, y, w, h, p, fill=None):
    fill = fill or p["soft"]
    rx = w / 2
    ry = 9
    return (
        f'<g><path d="M{x} {y+ry} v{h-2*ry} a{rx} {ry} 0 0 0 {w} 0 v{-(h-2*ry)}z" fill="{fill}" stroke="{p["ln"]}" stroke-opacity=".22" stroke-width="2"/>'
        f'<ellipse cx="{x+rx}" cy="{y+ry}" rx="{rx}" ry="{ry}" fill="{p["tint"]}" stroke="{p["ln"]}" stroke-opacity=".22" stroke-width="2"/></g>'
    )


def card(x, y, w, h, r, p, fill=None, op=1):
    fill = fill or p["surf"]
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" fill-opacity="{op}" '
        f'stroke="{p["ln"]}" stroke-opacity=".18" stroke-width="2"/>'
    )


def line(x1, y1, x2, y2, p, dash=False, col=None, w=3):
    col = col or p["deep"]
    d = ' stroke-dasharray="2 9"' if dash else ""
    return f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{col}" stroke-width="{w}" stroke-linecap="round"{d} fill="none"/>'


def hero(p):
    b = []
    b.append(f'<ellipse cx="320" cy="430" rx="230" ry="26" fill="{p["soft"]}" fill-opacity=".55"/>')
    b.append(cloud(430, 36, 1.1, p["soft"]))
    b.append(line(470, 130, 400, 192, p, dash=True, col=p["deep"]))
    b.append(f'<path d="M424 146 l16 16 M440 146 l-16 16" stroke="{p["deep"]}" stroke-width="4" stroke-linecap="round"/>')
    # sensors left
    for i, (cx, cy) in enumerate([(92, 150), (70, 252), (110, 350)]):
        b.append(line(cx + 22, cy, 232, 262, p, col=p["deep"], w=3))
        b.append(f'<circle cx="{cx}" cy="{cy}" r="26" fill="{p["surf"]}" stroke="{p["ln"]}" stroke-opacity=".18" stroke-width="2"/>')
        b.append(f'<circle cx="{cx}" cy="{cy}" r="10" fill="{p["deep"]}"/>')
        b.append(f'<circle cx="{cx}" cy="{cy}" r="17" fill="none" stroke="{p["deep"]}" stroke-opacity=".4" stroke-width="2"/>')
    # targets right
    for cy in (170, 262, 354):
        b.append(line(408, 262, 520, cy, p, col=p["deep"]))
        b.append(card(520, cy - 24, 76, 48, 14, p))
        b.append(f'<rect x="534" y="{cy-6}" width="34" height="6" rx="3" fill="{p["soft"]}"/>')
        b.append(f'<rect x="534" y="{cy+6}" width="22" height="6" rx="3" fill="{p["soft"]}"/>')
    # hub
    b.append(f'<rect x="232" y="196" width="176" height="132" rx="28" fill="{p["deep"]}"/>')
    for i in range(3):
        y = 220 + i * 30
        b.append(f'<rect x="256" y="{y}" width="92" height="12" rx="6" fill="{p["on"]}" fill-opacity=".85"/>')
        b.append(f'<circle cx="378" cy="{y+6}" r="6" fill="{p["on"]}" fill-opacity="{1 if i == 0 else .55}"/>')
    # WAL stack
    b.append(cyl(268, 360, 104, 56, p))
    b.append(f'<path d="M320 336 v14" stroke="{p["deep"]}" stroke-width="3" stroke-linecap="round"/>')
    return wrap("Nodra edge hub with local queue, sensors and optional cloud link", 640, 460, "\n".join(b), p)


def topology(p):
    b = []
    b.append(line(150, 130, 270, 130, p))
    b.append(card(36, 100, 118, 60, 18, p))
    b.append(f'<circle cx="68" cy="130" r="9" fill="{p["deep"]}"/><rect x="88" y="120" width="52" height="8" rx="4" fill="{p["soft"]}"/><rect x="88" y="134" width="34" height="8" rx="4" fill="{p["soft"]}"/>')
    b.append(f'<rect x="270" y="86" width="120" height="88" rx="24" fill="{p["deep"]}"/>')
    b.append(f'<rect x="292" y="110" width="76" height="10" rx="5" fill="{p["on"]}" fill-opacity=".85"/><rect x="292" y="132" width="52" height="10" rx="5" fill="{p["on"]}" fill-opacity=".55"/>')
    for i, cy in enumerate((50, 130, 210)):
        dash = ' stroke-dasharray="2 9"' if i == 2 else ""
        b.append(f'<path d="M390 130 C 430 130, 430 {cy}, 470 {cy}" stroke="{p["deep"]}" stroke-width="3" fill="none" stroke-linecap="round"{dash}/>')
        b.append(card(470, cy - 24, 94, 48, 14, p, fill=p["tint"] if i == 2 else None))
        b.append(f'<rect x="486" y="{cy-6}" width="44" height="7" rx="3.5" fill="{p["soft"]}"/><rect x="486" y="{cy+6}" width="28" height="7" rx="3.5" fill="{p["soft"]}"/>')
    return wrap("Sensors feed the Nodra runtime, which routes to MES, AI and cloud targets", 600, 260, "\n".join(b), p)


def empty_base(p):
    return f'<ellipse cx="160" cy="176" rx="110" ry="14" fill="{p["soft"]}" fill-opacity=".6"/>'


def sites(p):
    b = [empty_base(p)]
    b.append(line(70, 120, 160, 96, p, dash=True))
    b.append(line(160, 96, 250, 124, p, dash=True))
    for cx, cy, sc in ((70, 120, 1), (160, 96, 1.25), (250, 124, 1)):
        r = 22 * sc
        b.append(f'<path d="M{cx} {cy+r*1.7} C {cx-r*1.4} {cy+r*0.4}, {cx-r} {cy-r}, {cx} {cy-r} C {cx+r} {cy-r}, {cx+r*1.4} {cy+r*0.4}, {cx} {cy+r*1.7}z" fill="{p["deep"] if sc>1 else p["soft"]}" stroke="{p["ln"]}" stroke-opacity=".15" stroke-width="2"/>')
        b.append(f'<circle cx="{cx}" cy="{cy}" r="{r*0.42}" fill="{p["on"] if sc>1 else p["deep"]}"/>')
    return wrap("Empty map: no edge sites enrolled yet", 320, 200, "\n".join(b), p)


def devices(p):
    b = [empty_base(p)]
    b.append(card(52, 56, 130, 92, 18, p, fill=p["tint"]))
    b.append(card(98, 40, 130, 92, 18, p))
    b.append(f'<rect x="116" y="62" width="62" height="9" rx="4.5" fill="{p["deep"]}"/><rect x="116" y="80" width="94" height="8" rx="4" fill="{p["soft"]}"/><rect x="116" y="96" width="76" height="8" rx="4" fill="{p["soft"]}"/>')
    b.append(f'<circle cx="210" cy="66" r="6" fill="{p["deep"]}"/>')
    for x in (150, 172, 194):
        b.append(f'<path d="M{x} 132 v22" stroke="{p["ln"]}" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>')
    b.append(f'<path d="M232 108 h26 m-8 -8 l8 8 -8 8" stroke="{p["deep"]}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    return wrap("Empty device list with a device and its twin", 320, 200, "\n".join(b), p)


def dlq(p):
    b = [empty_base(p)]
    b.append(f'<path d="M62 112 h52 l10 18 h72 l10 -18 h52 v46 a14 14 0 0 1 -14 14 h-168 a14 14 0 0 1 -14 -14z" fill="{p["soft"]}" stroke="{p["ln"]}" stroke-opacity=".18" stroke-width="2"/>')
    b.append(card(96, 54, 128, 84, 14, p))
    b.append(f'<path d="M104 66 l56 40 l56 -40" stroke="{p["deep"]}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    b.append(f'<circle cx="224" cy="62" r="16" fill="{p["deep"]}"/><path d="M224 55 v9" stroke="{p["on"]}" stroke-width="3.5" stroke-linecap="round"/><circle cx="224" cy="70" r="2.2" fill="{p["on"]}"/>')
    return wrap("Empty dead-letter tray: nothing failed", 320, 200, "\n".join(b), p)


def ota(p):
    b = [empty_base(p)]
    b.append(card(112, 44, 96, 124, 22, p))
    b.append(f'<rect x="124" y="58" width="72" height="84" rx="12" fill="{p["tint"]}"/>')
    b.append(f'<path d="M160 120 v-46 m-16 16 l16 -16 16 16" stroke="{p["deep"]}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    b.append(f'<circle cx="160" cy="154" r="4" fill="{p["soft"]}"/>')
    for i, x in enumerate((44, 68, 252, 276)):
        b.append(f'<circle cx="{x}" cy="108" r="{7 if i in (1,2) else 5}" fill="{p["deep"] if i in (1,2) else p["soft"]}"/>')
    b.append(f'<path d="M80 108 h20 M220 108 h20" stroke="{p["deep"]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 8"/>')
    return wrap("Empty OTA campaign list: staged rollout waves", 320, 200, "\n".join(b), p)


def wal(p):
    b = [empty_base(p)]
    for i, y in enumerate((118, 84, 50)):
        b.append(cyl(94, y, 132, 56, p, fill=p["deep"] if i == 2 else p["soft"]))
    b.append(f'<path d="M244 100 a30 30 0 1 1 -8 -20" stroke="{p["deep"]}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M233 70 l8 12 l-14 3z" fill="{p["deep"]}"/>')
    return wrap("Durable queue stack with a replay arrow", 320, 200, "\n".join(b), p)


def generic(p):
    b = [empty_base(p)]
    b.append(card(60, 86, 76, 56, 16, p))
    b.append(line(136, 114, 184, 114, p))
    b.append(f'<path d="M176 106 l10 8 -10 8" stroke="{p["deep"]}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    b.append(f'<rect x="188" y="76" width="76" height="76" rx="20" fill="{p["deep"]}"/>')
    b.append(f'<rect x="204" y="98" width="44" height="8" rx="4" fill="{p["on"]}" fill-opacity=".85"/><rect x="204" y="116" width="30" height="8" rx="4" fill="{p["on"]}" fill-opacity=".55"/>')
    b.append(f'<rect x="76" y="106" width="30" height="7" rx="3.5" fill="{p["soft"]}"/><rect x="76" y="118" width="20" height="7" rx="3.5" fill="{p["soft"]}"/>')
    return wrap("Empty state: nothing configured yet", 320, 200, "\n".join(b), p)


ART = dict(hero=hero, topology=topology, sites=sites, devices=devices, dlq=dlq, ota=ota, wal=wal, generic=generic)

if __name__ == "__main__":
    for name, fn in ART.items():
        for mode, p in PAL.items():
            (ROOT / f"art-{name}-{mode}.svg").write_text(fn(p), encoding="utf-8")
    print(f"wrote {len(ART) * 2} files to {ROOT}")
