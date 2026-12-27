#!/bin/sh
# Assemble les outils des images vues de loin (loin.cjs et loin-essai.cjs). La carte elle-même est assemblée par « npm run build:enligne ».
cd "$(dirname "$0")" && X=../node_modules/.bin/esbuild
for v in "" "-essai"; do $X "src$v/loin.js" --bundle --minify --format=iife --global-name=Loin --outfile="loin$v.bundle.js" || exit 1; done
