# Allianzzz

Allianzzz est une extension Chrome et Firefox pour le jeu [Fourmizzz](https://www.fourmizzz.fr). 

Elle ajoute au jeu des outils pour jouer en alliance : membres de l'alliance sous la boîte Compte+, demandes de convois.

Elle ajoute également des fonctionnalités pratiques pour le joueur : suivi de l'armée en chasse et en attaque, historique du terrain de chasse (TDC), synthèse de la fourmilière. 

Version actuelle : **1.0.0**.

Dépôt : <https://github.com/bdienot/allianzzz>

Elle ajoute ses propres éléments (bandeau, boîtes, colonnes, entrée de menu) sans remplacer les pages du jeu, ne modifie
pas l'apparence des autres extensions installées, et ne dépend d'aucun service extérieur au jeu. Seule retouche d'un
élément du jeu : la jauge de terrain de la boîte d'infos est surlignée en rouge quand des ouvrières sont sans terrain.

## Installation ##

Allianzzz est publiée séparément pour chaque navigateur, à partir du même code :

- **Chrome** (version 111 ou plus récente) : sur la Chrome Web Store ;
- **Firefox** (version 140 ou plus récente) : sur addons.mozilla.org.

Pour essayer la version du dépôt :

- **Chrome** : télécharger ou cloner le dépôt, ouvrir `chrome://extensions`, activer le **mode développeur**, puis
  **Charger l'extension non empaquetée** et choisir le dossier du dépôt ;
- **Firefox** : produire le paquet Firefox (voir « Paquets » plus bas), ouvrir `about:debugging`, puis **Ce
  Firefox** → **Charger un module complémentaire temporaire…** et choisir `dist/allianzzz-<version>-firefox.zip`.
  Firefox le retire à sa fermeture. Le dossier du dépôt ne se charge pas directement dans Firefox : son manifeste est
  celui de Chrome.

L'extension n'agit que sur les pages `https://*.fourmizzz.fr`. Ses permissions :

| Permission | Usage |
|---|---|
| `storage`, `unlimitedStorage` | conserver l'historique TDC et l'historique de l'armée sans limite de taille |
| `webRequest` | retenir la composition des chasses et des attaques envoyées, par le formulaire du jeu ou par un outil tiers (requêtes vers `AcquerirTerrain.php` et `ennemie.php` seulement, observées sans être bloquées ni modifiées) |

À l'installation, le navigateur indique que l'extension peut lire et modifier les données des sites fourmizzz.fr.

### Changer d'installation ###

L'historique TDC et l'historique de l'armée sont liés à l'extension installée : à la version de la boutique, ou au
dossier depuis lequel Chrome la charge en mode développeur. Ils ne passent pas non plus d'un navigateur à l'autre.
Pour les emporter vers une autre installation, un autre ordinateur ou un autre navigateur : **Préférences → Mes
données → Exporter**, puis **Importer…** dans la nouvelle installation.

## Fonctionnalités ##

### Demandes de convois ###
Les membres de l'alliance qui ont Allianzzz demandent des pommes ou du bois, et suivent les convois envoyés pour
eux. Tout est rangé sur le forum de l'alliance, dans la section visible « Convois Allianzzz » : chaque demande est un
sujet, et chaque événement (convoi envoyé, annulé, demande close) un message lisible par tous.
- **Création de la section** : automatique, par l'extension du premier administrateur du forum qui ouvre le forum.
- **Page Commerce** : demandes de l'alliance (reste à envoyer, en route, échéance) avec un bouton « Livrer » qui
  remplit le formulaire du jeu selon les stocks et les ouvrières disponibles ; mes demandes, nouvelle demande, clôture.
  Une nouvelle demande est préremplie avec la place restante dans les entrepôts (capacité moins stock), ou au choix
  leur capacité totale, ou rien (Préférences → Alliance).
- **Convois comptés** une fois acceptés par le jeu ; un convoi annulé dans le jeu est retiré de la demande.
- **Demande entièrement livrée** signalée au demandeur, qui la clôt après avoir vérifié ce qu'il a reçu : la
  confirmation liste les convois annoncés sur le forum et leurs expéditeurs (n'importe quel membre peut écrire sur le
  forum, rien n'est donc clos sans le demandeur).
- **Rappel** du nombre de demandes ouvertes dans la colonne de gauche, sous les membres de l'alliance (forum relu
  au plus tous les quarts d'heure).

### Bandeau d'icônes ###
Le bandeau à droite (ou en bas) de la page ouvre quatre fenêtres depuis n'importe quelle page :
- **Convois** : demandes de l'alliance et les vôtres, nouvelle demande, clôture. Une pastille donne le nombre de
  demandes ouvertes. En tête, **votre part du jour** (chaîne de l'alliance) : la production de bois de l'alliance
  (terrain de chasse × 48 par jour) est partagée en parts égales. Un receveur demande sa part en un clic (limitée à la
  place libre de son entrepôt), une fois par jour (heure de Paris) ; un donneur voit ce qu'il doit envoyer et ce qu'il a
  déjà envoyé aujourd'hui pour la chaîne, et « Livrer » ne propose pas plus que le reste de sa part. Seules les demandes
  faites par « Demander ma part » font partie de la chaîne : une autre demande de bois (pour une construction…) reste une
  demande ordinaire. La part de chaque membre est dépliable sous le bloc, avec un bouton « Livrer » pour envoyer directement
  sa part à un membre qui ne l'a pas demandée ni reçue aujourd'hui (utile pour ceux qui n'ont pas l'extension). Une
  livraison directe est notée sur le forum, dans le sujet « Chaîne : livraisons directes » du jour : les autres donneurs ne
  livrent que ce qui manque, et le receveur ne demande que le reste de sa part.
  Seul le bois compte, et la part de la colonie d'un membre colonisé n'est pas reportée.
- **Armée** : armée complète (terrain, dôme, loge, chasses, attaques) et sorties en cours.
- **Historique TDC** : terrain actuel, variation sur 24 heures, 7 et 30 jours, derniers événements.
- **Préférences** : alliance (section des convois, préremplissage des demandes), apparence (position et affichage du bandeau, couleurs, effet
  d'ouverture des fenêtres), export et import des données.

### Pages du jeu ###
- **Compte+** : boîte « Alliance » à part, sous la boîte Compte+ du jeu : liste des membres (état, portée d'attaque
  et de défense), arrêtée au bas de la fenêtre et qui défile, suivie du rappel des demandes de convois. Sans Compte+, l'extension recrée la boîte : pontes, constructions, recherches,
  attaques, convois et chasses en cours, relevés au passage sur les pages du jeu.
- **Synthèse** de la fourmilière (ressources, reine, constructions, recherches, armée, historique TDC), par l'entrée
  « Synthèse » ajoutée au menu « Fourmilière » du jeu. Elle s'ouvre sur `fourmiliere.php#o_synthese` (onglets
  `#o_armee` et `#o_historique`) ; sans ce marqueur, la page « Ma Fourmilière » du jeu reste telle quelle.
- **Historique TDC** : lecture des rapports de la messagerie (attaques, invasions, butins, chasses, rébellions),
  graphique d'évolution, statistiques et filtres ; historique conservé sans limite, uniquement sur votre ordinateur.
- **Armée** : colonnes « En chasse », « En attaque » et « Total » ajoutées au tableau du jeu, et sorties en cours
  sous le tableau. La composition et le lieu de chaque sortie sont retenus à l'envoi (formulaire du jeu ou outil
  tiers) ; ils sont aussi lus dans la ligne que le jeu affiche, même pour une sortie lancée depuis un autre appareil
  ou avant l'installation : toujours pour une attaque (page Armée), avec le Compte+ pour une chasse (page Ressources).

### Vos données et le jeu ###
- **Rien ne quitte votre navigateur**, sauf les demandes de convois, écrites sur le forum de votre alliance.
- **Section des convois créée automatiquement** : si vous êtes administrateur du forum de l'alliance et qu'il n'a
  pas encore de section « Convois Allianzzz », elle est créée (une seule fois) quand vous ouvrez le forum.
- **Effacer vos données** : désinstaller l'extension efface son propre stockage ; le reste (membres, sorties,
  préférences, copie de l'API) est rangé dans le stockage du site fourmizzz.fr et s'efface avec les données du site.
- **Données publiques** : les profils et les alliances viennent de l'[API officielle de Fourmizzz](https://www.fourmizzz.fr/developer.php),
  avec une copie locale téléchargée une fois par publication.
- **Aucune action de jeu automatique** : « Livrer » remplit le formulaire de convoi du jeu, et le convoi ne part
  qu'à votre clic. Les seuls envois de l'extension sont les messages du forum des convois.

## Organisation du code ##

Pas de bundler : les scripts sont chargés dans l'ordre du `manifest.json` et partagent un même espace global.

| Dossier | Contenu |
|---|---|
| `js/lib/` | bibliothèques (jQuery, Chart.js, moment, numeral) |
| `js/donnees/` | constantes du jeu (`constantes.js`), effets des constructions par niveau (`couts.js`) |
| `js/commun/` | outils partagés : `Donnees` (stockage), `Texte`, `Temps`, `Dom`, `Interface` (notifications, infobulles, autocomplétion, onglets, déplacement et effets des boîtes), `Jeu` (lecture de la page du jeu) |
| `js/modele/` | objets du jeu : joueur, alliance, armée, combat, préférence, demande de convoi |
| `js/service/` | lecture et enregistrement : API du jeu, forum d'alliance, messagerie, historiques, troupes dehors, synthèse |
| `js/vue/` | affichages partagés par plusieurs pages : armée, historique TDC, graphiques (`Graphique`, seul fichier qui appelle Chart.js), entrée de menu « Synthèse » |
| `js/boite/` | fenêtres ouvertes depuis le bandeau, et boîte Compte+ |
| `js/page/` | enrichissement de chaque page du jeu (une classe par page) |
| `js/content.js` | démarrage et table des routes (page du jeu → classe de page) |
| `css/` | `allianzzz.css` (rangée en sections, avec un sommaire en tête), `historique.css`, `armee.css` |
| `tests/` | tests automatiques (Node.js et jsdom), hors des paquets de l'extension |
| `outils/` | production des paquets Chrome et Firefox, hors des paquets de l'extension |

Conventions : indentation de 4 espaces (voir `.editorconfig`), textes en français, identifiants et classes CSS
préfixés `o_` en camelCase, en-tête de chaque fichier « chemin / rôle / origine », fins de ligne LF.
Comparaisons strictes (`===`, seul `== null` est admis), messages de console réduits aux avertissements et préfixés
« Allianzzz : », tout texte venu du jeu ou du stockage passé par `Texte.echapper` avant d'être inséré dans la page.

Cohabitation avec le jeu et les autres extensions :

- tout ce que l'extension ajoute à la page porte le préfixe `o_` (identifiants, classes, animations) ;
- aucun gestionnaire n'est écrit dans le HTML (`onclick=…`), aucun script n'est exécuté dans la page du jeu et
  aucune fonction du jeu n'est appelée ;
- les rares règles CSS qui visent un élément du jeu sont listées dans `tests/conflits.test.js`.

### Bibliothèques ###

Les fichiers de `js/lib/` ne portent pas de numéro de version dans leur nom ; les versions sont notées ici.

| Fichier | Bibliothèque | Version | Licence |
|---|---|---|---|
| `jquery.min.js` | jQuery | 4.1.0 | MIT |
| `moment.min.js`, `moment-locale-fr.js` | Moment.js | 2.31.0 | MIT |
| `moment-duration-format.js` | moment-duration-format | 2.3.2 | MIT |
| `numeral.js`, `numeral-locale-fr.js` | Numeral.js | 2.0.6 | MIT |
| `chart.min.js` | Chart.js | 4.6.3 | MIT |

Pour mettre à jour une bibliothèque : remplacer le fichier par celui du paquet npm du même nom, mettre le tableau à
jour, puis lancer les tests.

### Données enregistrées ###

Toutes les clés enregistrées par l'extension commencent par `allianzzz_` (`js/commun/Donnees.js`) :

- **stockage du site** (`localStorage`, `sessionStorage`), propre à chaque serveur du jeu : préférences, caches,
  états en cours ;
- **stockage de l'extension** (`chrome.storage.local`, que Firefox fournit aussi) : historique TDC et historique de l'armée, une clé par serveur ;
- **IndexedDB** (`allianzzz_api`) : copie des exports publics de Fourmizzz, retéléchargée au besoin.

Le stockage de l'extension est lié à l'extension installée : installée depuis un autre dossier, une autre boutique
ou dans un autre navigateur, elle repart sans historique. Pour le garder, utiliser **Préférences → Mes données → Exporter** dans l'ancienne installation, puis
**Importer…** dans la nouvelle. L'import ajoute ce qui manque et ne remplace rien.

### Tests ###

Les tests tournent avec Node.js, sans navigateur :

```
cd tests
npm install
npm test
```

`npm test` lance tous les fichiers `tests/*.test.js`, puis des vérifications sur le projet (syntaxe, fichiers du
manifeste, encodage, fins de ligne). `node lancer.js convois bandeau` ne lance que les tests nommés.

Certains tests lisent de vraies pages du jeu, rangées dans `tests/donnees/`. Ce dossier contient des données de
compte : il n'est pas publié, et ces tests sont sautés quand il est absent.

### Paquets ###

```
sh outils/empaqueter.sh
```

produit, à partir du dernier commit (les modifications non commitées n'y sont pas), les deux paquets à déposer :

- `dist/allianzzz-<version>-chrome.zip` pour la Chrome Web Store, avec `manifest.json` tel quel ;
- `dist/allianzzz-<version>-firefox.zip` pour addons.mozilla.org, avec un manifeste adapté par
  `outils/manifeste-firefox.js`. Les différences sont rangées dans `outils/firefox.json` : service d'arrière-plan
  en `scripts` (Firefox ne lance pas de `service_worker`), identifiant Firefox `allianzzz@bdienot.github.io`,
  Firefox 140 et Firefox pour Android 142 au minimum, aucune collecte de données déclarée.

Le code, les styles et les images sont les mêmes dans les deux paquets. Il faut Node.js pour le paquet Firefox.
Avant un dépôt sur addons.mozilla.org, `addons-linter` (paquet npm de Mozilla) contrôle le paquet Firefox.

## Auteurs ##

Une partie du code vient de travaux antérieurs de Hraesvelg et de GuiEpi, publiés sous la licence GPL-3.0 ; les
fichiers concernés portent leur nom dans leur en-tête. Les bibliothèques utilisées sont listées plus haut, avec
leur licence.

Allianzzz n'est ni éditée ni soutenue par l'éditeur de Fourmizzz.

## Licence ##

Allianzzz est un logiciel libre, distribué sous la licence publique générale GNU, version 3 (GPL-3.0).
Le texte complet est dans le fichier [LICENSE](LICENSE). Vous pouvez l'utiliser, l'étudier, le modifier
et le redistribuer aux conditions de cette licence ; il est fourni sans aucune garantie.
