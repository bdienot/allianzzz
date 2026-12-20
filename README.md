# Allianzzz

Allianzzz est une extension Chrome pour le jeu [Fourmizzz](https://www.fourmizzz.fr). Elle ajoute aux pages du jeu
des outils pour jouer en alliance : demandes de convois, suivi de l'armée, historique du terrain de chasse (TDC),
synthèse de la fourmilière. Version actuelle : **1.0.0**.

Dépôt : <https://github.com/bdienot/allianzzz>

Elle ne modifie ni l'apparence des éléments du jeu ni celle des autres extensions installées, et ne dépend d'aucun
service extérieur au jeu.

## Installation ##

1. Télécharger ou cloner le dépôt : <https://github.com/bdienot/allianzzz>.
2. Dans Chrome (version 111 ou plus récente), ouvrir `chrome://extensions` et activer le **mode développeur**.
3. Cliquer sur **Charger l'extension non empaquetée** et choisir le dossier du dépôt.

L'extension n'agit que sur les pages `https://*.fourmizzz.fr`. Ses permissions :

| Permission | Usage |
|---|---|
| `storage`, `unlimitedStorage` | conserver l'historique TDC et l'historique de l'armée sans limite de taille |
| `webRequest` | lire la composition des chasses envoyées en arrière-plan par un outil tiers (requêtes vers `AcquerirTerrain.php` seulement, observées sans être bloquées ni modifiées) |

Chrome n'affiche aucun avertissement pour ces permissions.

### Changer d'installation ###

L'historique TDC et l'historique de l'armée sont liés à l'extension installée, c'est-à-dire au dossier depuis lequel
Chrome la charge. Pour les emporter vers un autre dossier ou un autre ordinateur : **Préférences → Mes données →
Exporter**, puis **Importer…** dans la nouvelle installation.

## Fonctionnalités ##

### Demandes de convois ###
Les membres de l'alliance qui ont Allianzzz demandent des pommes ou du bois, et suivent les convois envoyés pour
eux. Tout est rangé sur le forum de l'alliance, dans la section visible « Convois Allianzzz » : chaque demande est un
sujet, et chaque événement (convoi envoyé, annulé, demande close) un message lisible par tous.
- **Création de la section** : automatique, par l'extension du premier administrateur du forum qui ouvre le forum.
- **Page Commerce** : demandes de l'alliance (reste à envoyer, en route, échéance) avec un bouton « Livrer » qui
  remplit le formulaire du jeu selon les stocks et les ouvrières disponibles ; mes demandes, nouvelle demande, clôture.
- **Convois comptés** une fois acceptés par le jeu ; un convoi annulé dans le jeu est retiré de la demande.
- **Demande entièrement livrée** signalée au demandeur, qui la clôt après avoir vérifié ce qu'il a reçu : la
  confirmation liste les convois annoncés sur le forum et leurs expéditeurs (n'importe quel membre peut écrire sur le
  forum, rien n'est donc clos sans le demandeur).
- **Rappel** du nombre de demandes ouvertes dans la colonne de gauche, sous les membres de l'alliance (forum relu
  au plus tous les quarts d'heure).

### Bandeau d'icônes ###
Le bandeau à droite (ou en bas) de la page ouvre quatre fenêtres depuis n'importe quelle page :
- **Convois** : demandes de l'alliance et les vôtres, nouvelle demande, clôture. Une pastille donne le nombre de
  demandes ouvertes.
- **Armée** : armée complète (terrain, dôme, loge, chasses, attaques) et sorties en cours.
- **Historique TDC** : terrain actuel, variation sur 24 heures, 7 et 30 jours, derniers événements.
- **Préférences** : réglages généraux, alliance, apparence, export et import des données, nouveautés de la version.

### Pages du jeu ###
- **Synthèse** de la fourmilière (ressources, reine, constructions, recherches, armée, historique TDC), par l'entrée
  « Synthèse » ajoutée au menu « Fourmilière » du jeu.
- **Historique TDC** : lecture des rapports de la messagerie (attaques, invasions, butins, chasses, rébellions),
  graphique d'évolution, statistiques et filtres ; historique conservé sans limite, uniquement sur votre ordinateur.
- **Reine** : unités en garnison, en chasse et en attaque.
- **Construction** et **Laboratoire** : onglet « Coûts » avec les courbes par niveau.
- **Ressources** : affectation des ouvrières (nourriture, matériaux ou ratio) préparée dans le formulaire du jeu, à
  valider par son bouton ; annulation, l'une après l'autre, des chasses que le jeu propose d'annuler.
- **Messagerie** : vols et invasions faits par un membre de l'alliance en vert.
- **Boîte d'infos** : heure du jeu, infobulles des stocks (capacité, place libre, production, entrepôt plein).
- **Liste ennemie** : temps de trajet jusqu'à chaque ennemi.
- **Membres de l'alliance** : effectifs par état et totaux, sous le tableau du jeu, qui n'est pas modifié.
- **Compte+** : liste des membres de l'alliance dans la boîte du jeu.

### Vos données et le jeu ###
- **Rien ne quitte votre navigateur**, sauf les demandes de convois, écrites sur le forum de votre alliance.
- **Données publiques** : les profils et les alliances viennent de l'[API officielle de Fourmizzz](https://www.fourmizzz.fr/developer.php),
  avec une copie locale téléchargée une fois par publication.
- **Respect des protections du jeu** : une action est envoyée à la fois, avec le jeton du formulaire relu à chaque
  fois, au moins 2 secondes entre deux envois, une confirmation, et un arrêt au premier refus.

## Organisation du code ##

Pas de bundler : les scripts sont chargés dans l'ordre du `manifest.json` et partagent un même espace global.

| Dossier | Contenu |
|---|---|
| `js/lib/` | bibliothèques (jQuery, Chart.js, DataTables, moment, numeral) |
| `js/donnees/` | constantes du jeu (`constantes.js`), coûts (`couts.js`) |
| `js/commun/` | outils partagés : `Donnees` (stockage), `Texte`, `Temps`, `Dom`, `Interface` (notifications, infobulles, autocomplétion, onglets, déplacement et effets des boîtes), `Jeu` (lecture de la page du jeu) |
| `js/modele/` | objets du jeu : joueur, alliance, armée, combat, trajet, préférence, demande de convoi |
| `js/service/` | lecture et enregistrement : API du jeu, forum d'alliance, messagerie, historiques, troupes dehors, synthèse |
| `js/vue/` | affichages partagés par plusieurs pages : armée, historique TDC, graphiques (`Graphique`, seul fichier qui appelle Chart.js), entrée de menu « Synthèse » |
| `js/boite/` | fenêtres ouvertes depuis le bandeau, et boîte Compte+ |
| `js/page/` | enrichissement de chaque page du jeu (une classe par page) |
| `js/content.js` | démarrage et table des routes (page du jeu → classe de page) |
| `js/pont.js` | seul script exécuté dans la page du jeu : appelle, au clic, quatre fonctions du jeu autorisées |
| `css/` | `allianzzz.css` (rangée en sections, avec un sommaire en tête), `historique.css` |
| `tests/` | tests automatiques (Node.js et jsdom), hors de l'extension chargée par Chrome |
| `outils/` | `limiter-css.js` : limite la feuille de style de DataTables aux éléments de l'extension |

Conventions : indentation de 4 espaces (voir `.editorconfig`), textes en français, identifiants et classes CSS
préfixés `o_` en camelCase, en-tête de chaque fichier « chemin / rôle / origine », fins de ligne LF.
Comparaisons strictes (`===`, seul `== null` est admis), messages de console réduits aux avertissements et préfixés
« Allianzzz : », tout texte venu du jeu ou du stockage passé par `Texte.echapper` avant d'être inséré dans la page.

Cohabitation avec le jeu et les autres extensions :

- tout ce que l'extension ajoute à la page porte le préfixe `o_` (identifiants, classes, animations) ;
- la feuille de DataTables ne s'applique qu'aux éléments marqués `o_dt` (marquage automatique dans
  `js/content.js`) ; après une mise à jour de cette feuille, relancer `node outils/limiter-css.js css/datatables.css o_dt` ;
- aucun gestionnaire n'est écrit dans le HTML (`onclick=…`) ; pour appeler une fonction du jeu, un élément porte
  `data-o-jeu='["fonction", "argument"]'` et `js/pont.js` fait l'appel ;
- les rares règles CSS qui visent un élément du jeu sont listées dans `tests/conflits.test.js`.

### Bibliothèques ###

Les fichiers de `js/lib/` ne portent pas de numéro de version dans leur nom ; les versions sont notées ici.

| Fichier | Bibliothèque | Version | Licence |
|---|---|---|---|
| `jquery.min.js` | jQuery | 4.1.0 | MIT |
| `datatables.min.js` | DataTables 3.1.8, Buttons 4.1.4 (colonnes, copie, CSV, Excel), Responsive 4.1.1, JSZip 3.10.2 | voir ci-contre | MIT (JSZip : MIT ou GPL-3.0) |
| `moment.min.js`, `moment-locale-fr.js` | Moment.js | 2.31.0 | MIT |
| `moment-duration-format.js` | moment-duration-format | 2.3.2 | MIT |
| `numeral.js`, `numeral-locale-fr.js` | Numeral.js | 2.0.6 | MIT |
| `chart.min.js` | Chart.js | 4.6.3 | MIT |

Pour mettre à jour une bibliothèque : remplacer le fichier par celui du paquet npm du même nom, mettre le tableau à
jour, puis lancer les tests. `datatables.min.js` est la suite, dans cet ordre, des fichiers `jszip.min.js`,
`dataTables.min.js`, `dataTables.buttons.min.js`, `buttons.colVis.min.js`, `buttons.html5.min.js` et
`dataTables.responsive.min.js` ; `css/datatables.css` est la suite des trois feuilles `*.dataTables.min.css`
(DataTables, Buttons, Responsive), passée ensuite dans `outils/limiter-css.js`.

### Données enregistrées ###

Toutes les clés enregistrées par l'extension commencent par `allianzzz_` (`js/commun/Donnees.js`) :

- **stockage du site** (`localStorage`, `sessionStorage`), propre à chaque serveur du jeu : préférences, caches,
  états en cours ;
- **stockage de l'extension** (`chrome.storage.local`) : historique TDC et historique de l'armée, une clé par serveur ;
- **IndexedDB** (`allianzzz_api`) : copie des exports publics de Fourmizzz, retéléchargée au besoin.

Le stockage de l'extension est lié à l'extension installée : installée depuis un autre dossier, elle repart sans
historique. Pour le garder, utiliser **Préférences → Mes données → Exporter** dans l'ancienne installation, puis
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

## Auteurs ##

Une partie du code vient de travaux antérieurs de Hraesvelg et de GuiEpi, publiés sous la licence GPL-3.0 ; les
fichiers concernés portent leur nom dans leur en-tête. Les bibliothèques utilisées sont listées plus haut, avec
leur licence.

Allianzzz n'est ni éditée ni soutenue par l'éditeur de Fourmizzz.

## Licence ##

Allianzzz est un logiciel libre, distribué sous la licence publique générale GNU, version 3 (GPL-3.0).
Le texte complet est dans le fichier [LICENSE](LICENSE). Vous pouvez l'utiliser, l'étudier, le modifier
et le redistribuer aux conditions de cette licence ; il est fourni sans aucune garantie.
