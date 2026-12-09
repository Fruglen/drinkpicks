#!/bin/bash
# Makes the app's brand bottle pictures (app/assets/bottles/*.webp) from the website's bottle photos.
# Needs a Mac (Apple subject masking) and cwebp (brew install webp).
set -euo pipefail
cd "$(dirname "$0")"
root="$(cd ../../.. && pwd)"
tmp="$(mktemp -d)"
swiftc -O cutout.swift -o "$tmp/cutout"
"$tmp/cutout" "$root/design-kit/images/brand-bottles" "$tmp/png"
mkdir -p "$root/app/assets/bottles"
for f in "$tmp"/png/*.png; do
  cwebp -quiet -q 90 -alpha_q 100 -exact "$f" -o "$root/app/assets/bottles/$(basename "$f" .png).webp"
done
rm -rf "$tmp"
ls "$root/app/assets/bottles"
