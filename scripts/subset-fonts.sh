#!/usr/bin/env bash
# Rebuilds src/fonts/*.woff2: Inter and Barlow Condensed, cut down to what the
# app draws. Same characters as Fontsource's "latin" subset (Portuguese and
# punctuation), but only the OpenType features the app uses (kerning,
# ligatures, accents). Inter's stylistic sets and alternates were ~25% of
# each file.
#
# Needs fonttools: pip install fonttools brotli
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
npm install --no-save --prefix "$tmp" @fontsource/inter@5 @fontsource/barlow-condensed@5 >/dev/null
UNICODES="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
for font in inter-latin-400 inter-latin-500 inter-latin-600 barlow-condensed-latin-600 barlow-condensed-latin-700 barlow-condensed-latin-800; do
  src=$(ls "$tmp"/node_modules/@fontsource/*/files/"$font"-normal.woff2)
  pyftsubset "$src" --unicodes="$UNICODES" --layout-features="kern,liga,calt,ccmp,locl,mark,mkmk" \
    --flavor=woff2 --output-file="src/fonts/$font.woff2"
done
cp "$tmp"/node_modules/@fontsource/inter/LICENSE src/fonts/LICENSE-Inter.txt
cp "$tmp"/node_modules/@fontsource/barlow-condensed/LICENSE src/fonts/LICENSE-BarlowCondensed.txt
rm -rf "$tmp"
