#!/bin/sh
# Assemble l'outil des images vues de loin (loin.cjs). La carte elle-même est assemblée par « npm run build:enligne ».
cd "$(dirname "$0")" && ../node_modules/.bin/esbuild src/loin.js --bundle --minify --format=iife --global-name=Loin --outfile=loin.bundle.js
