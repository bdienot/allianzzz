#!/bin/sh
# outils/empaqueter.sh
# Paquets à déposer, construits depuis le dernier commit (les modifications non commitées du code n'y sont pas) :
#   dist/allianzzz-<version>-chrome.zip  pour la Chrome Web Store, avec manifest.json tel quel ;
#   dist/allianzzz-<version>-firefox.zip pour addons.mozilla.org, avec le manifeste adapté par
#                                        outils/manifeste-firefox.js (différences dans outils/firefox.json).
# Seuls les fichiers de l'extension y entrent : ni tests ni outils. Il faut Node.js pour le paquet Firefox.
set -e
cd "$(dirname "$0")/.."
version=$(git show HEAD:manifest.json | sed -n 's/.*"version" *: *"\([^"]*\)".*/\1/p')
mkdir -p dist/firefox
git archive --format=zip -o "dist/allianzzz-$version-chrome.zip" HEAD manifest.json LICENSE js css images
git show HEAD:manifest.json > dist/firefox/manifest-chrome.json
node outils/manifeste-firefox.js dist/firefox/manifest-chrome.json dist/firefox/manifest.json
git archive --format=zip -o "dist/allianzzz-$version-firefox.zip" --add-file=dist/firefox/manifest.json HEAD LICENSE js css images
rm -r dist/firefox
echo "dist/allianzzz-$version-chrome.zip"
echo "dist/allianzzz-$version-firefox.zip"
