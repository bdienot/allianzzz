#!/bin/sh
# outils/empaqueter.sh
# Paquet à déposer sur la Chrome Web Store : dist/allianzzz-<version>.zip, construit depuis le dernier commit
# (les modifications non commitées n'y sont pas). Seuls les fichiers de l'extension y entrent : ni tests ni outils.
set -e
cd "$(dirname "$0")/.."
version=$(git show HEAD:manifest.json | sed -n 's/.*"version" *: *"\([^"]*\)".*/\1/p')
mkdir -p dist
git archive --format=zip -o "dist/allianzzz-$version.zip" HEAD manifest.json LICENSE js css images
echo "dist/allianzzz-$version.zip"
