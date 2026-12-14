#!/usr/bin/env python3
"""Split each font in src/fonts/source/ into a small core file and an extended file.

The core holds what the pages actually draw: ASCII, the Portuguese letters, and the few symbols the
app and the landing use. It gets preloaded. The extended file holds every other character the
source file has; its unicode-range keeps it from downloading unless a page draws one of them (a
name with "ñ", "ö", "ß"...). Barlow Condensed 800 only shows uppercase headlines on /sobre, so its
core has no lowercase letters.

The core keeps only kern, liga and calt: ccmp, locl, mark and mkmk change nothing for these
characters in pt-BR. The extended file keeps every feature the source file has.

Rewrites the Inter and Barlow Condensed @font-face rules in src/fonts/app.css and landing.css and
leaves the other rules (the fallback faces) as they are.

Needs fonttools and brotli: pip install fonttools brotli
"""
import re
import subprocess
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / 'src' / 'fonts'

CORE = (
    [chr(c) for c in range(0x20, 0x7F)]
    + list(' ª·º×–—‘’“”…›')
    + list('ÀÁÂÃÇÉÊÍÓÔÕÚÜàáâãçéêíóôõúü')
)
UPPERCASE_CORE = [c for c in CORE if not c.islower() or c in 'ªº']
# tnum is not in the source files today; it is listed so that tabular-nums works once it is.
CORE_FEATURES = 'kern,liga,calt,tnum'
EXT_FEATURES = 'kern,liga,calt,tnum,ccmp,locl,mark,mkmk'

# (family, weight, file stem, core characters, stylesheets that declare it)
FACES = [
    ('Inter', 400, 'inter-latin-400', CORE, ['app.css', 'landing.css']),
    ('Inter', 500, 'inter-latin-500', CORE, ['app.css', 'landing.css']),
    ('Inter', 600, 'inter-latin-600', CORE, ['app.css', 'landing.css']),
    ('Barlow Condensed', 600, 'barlow-condensed-latin-600', CORE, ['app.css', 'landing.css']),
    ('Barlow Condensed', 700, 'barlow-condensed-latin-700', CORE, ['app.css', 'landing.css']),
    ('Barlow Condensed', 800, 'barlow-condensed-latin-800', UPPERCASE_CORE, ['landing.css']),
]


def ranges(codepoints):
    out, run = [], None
    for c in sorted(codepoints):
        if run and c == run[1] + 1:
            run[1] = c
        else:
            run = [c, c]
            out.append(run)
    return ', '.join(f'U+{a:04X}' if a == b else f'U+{a:04X}-{b:04X}' for a, b in out)


def subset(source, codepoints, features, output):
    subprocess.run(
        ['pyftsubset', str(source), f'--unicodes={",".join(f"{c:04X}" for c in sorted(codepoints))}',
         f'--layout-features={features}', '--flavor=woff2', f'--output-file={output}'],
        check=True,
    )


def face(family, weight, file, unicode_range):
    return (
        "@font-face {\n"
        f"  font-family: '{family}';\n"
        "  font-style: normal;\n"
        "  font-display: swap;\n"
        f"  font-weight: {weight};\n"
        f"  src: url(./{file}) format('woff2');\n"
        f"  unicode-range: {unicode_range};\n"
        "}\n"
    )


rules = {}
for family, weight, stem, core_chars, sheets in FACES:
    source = FONTS / 'source' / f'{stem}.woff2'
    cmap = set(TTFont(source).getBestCmap())
    core = {ord(c) for c in core_chars} & cmap
    ext = {c for c in cmap - core if c >= 0x20}
    subset(source, core, CORE_FEATURES, FONTS / f'{stem}-core.woff2')
    subset(source, ext, EXT_FEATURES, FONTS / f'{stem}-ext.woff2')
    css = face(family, weight, f'{stem}-core.woff2', ranges(core)) + '\n' + face(family, weight, f'{stem}-ext.woff2', ranges(ext))
    for sheet in sheets:
        rules.setdefault(sheet, []).append(css)

for sheet, blocks in rules.items():
    path = FONTS / sheet
    rest = re.sub(r"@font-face\s*\{[^}]*font-family:\s*'(?:Inter|Barlow Condensed)';[^}]*\}\s*", '', path.read_text())
    path.write_text('\n'.join(blocks) + ('\n' + rest.lstrip() if rest.strip() else ''))
