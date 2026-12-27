# Allianzzz

Allianzzz est une extension Chrome et Firefox pour le jeu [Fourmizzz](https://www.fourmizzz.fr). 

Elle ajoute au jeu des outils pour jouer en alliance : membres de l'alliance sous la boîte Compte+, demandes de convois.

Elle ajoute également des fonctionnalités pratiques pour le joueur : suivi de l'armée en chasse et en attaque, historique du terrain de chasse (TDC), synthèse de la fourmilière. 

Version actuelle : **1.0.1**.

Site officiel : <https://allianzzz.fr>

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
Les membres de l'alliance qui ont Allianzzz demandent leur part de bois du jour (chaîne de l'alliance), et suivent
les convois envoyés pour eux. Tout est rangé sur le forum de l'alliance, dans la section visible « Convois Allianzzz » : chaque joueur y a
un sujet par mois, « Convois de Pseudo (12/2026) : ouverte, reste 3M, en route 12,1M », et chaque événement (demande, convoi envoyé, reçu ou annulé, clôture) y est un message ajouté
à la suite, lisible par tous. Les messages ne sont jamais modifiés ; seul le titre l'est, par l'extension du joueur. Les sujets des
versions précédentes (un par demande, « [Ouverte] » ou « [Close] ») restent lus et complétés, sans conversion.
- **Bilan de fin de mois** : à partir du 2, une fois les demandes closes et les convois arrivés, l'extension du joueur ajoute à son
  sujet du mois passé le bois reçu en tout et par expéditeur (livraisons directes comprises) ; le titre devient « terminé, reçu 212M ».
  Ce qui est écrit après le bilan ne compte plus. Ne supprimez pas ces sujets : ils servent d'archive.
- **Historique par joueur** (Synthèse, onglet Chaîne) : bois reçu mois par mois et par expéditeur, lu à la demande d'après les bilans.
- **Création de la section** : automatique, par l'extension du premier administrateur du forum qui ouvre le forum.
- **Page Commerce et boîte Convois** (bandeau) : votre part du jour et la chaîne de l'alliance, toujours affichée. Pour chaque membre : sa part,
  sa demande de part (reste), ses convois en route (bois, heure d'arrivée, expéditeur) et un bouton : « Livrer » sert sa demande ou lui envoie sa part
  directement, en remplissant le formulaire du jeu selon les stocks et les ouvrières disponibles ; « Clore » ferme votre
  demande une fois reçue.
- **Convois comptés** une fois acceptés par le jeu ; un convoi annulé dans le jeu est retiré de la demande.
- **Convois reçus relevés dans les messages du jeu** (« X vient de vous livrer … ») par l'extension du demandeur, quand
  il affiche la page Commerce ou la boîte Convois (messagerie relue au plus toutes les 2 minutes) : chaque convoi reçu
  d'un membre de l'alliance après la demande est noté dans le sujet de la demande où il a été annoncé (sinon la plus ancienne ;
  une livraison directe de la part du jour, même de la veille, n'est pas comptée), y compris ceux des membres sans l'extension, qui n'écrivent rien sur le
  forum. Les autres donneurs voient ainsi le vrai reste.
- **Fin de journée** : à minuit (heure de Paris), une demande de part de la veille encore incomplète n'est plus servie ;
  l'extension de son demandeur la clôt au premier passage (« journée terminée », le reste est abandonné), et la part du
  jour peut être demandée ou livrée directement.
- **Convois en route relevés sur la page Commerce** (« Vous allez recevoir … ») : un convoi que son expéditeur n'a pas
  annoncé (membre sans l'extension) est noté dans votre demande de part ouverte, même si elle est déjà couverte (ou dans celle du jour déjà close), et retiré s'il est annulé. Annoncé des
  deux côtés, il ne compte qu'une fois.
- **Clôture automatique** dès que les messages du jeu montrent toute la demande reçue. Un convoi seulement annoncé sur
  le forum ne la clôt jamais (n'importe quel membre peut y écrire) : « Clore » reste là pour clore à la main. Les
  conversations « Convoi reçu » lues sont marquées comme lues dans le jeu.
- **Historique des convois** (7, 14 ou 30 jours) : un tableau par jour, qui réunit par destinataire la part demandée et les convois
  arrivés ; les convois en route sont dans celui d'aujourd'hui. Les quantités sont les chargements réels, même au-delà de la
  part demandée.
- **Rappel** du nombre de demandes de part ouvertes dans la colonne de gauche, sous les membres de l'alliance (forum relu
  au plus tous les quarts d'heure).

### Bandeau d'icônes ###
Le bandeau à droite (ou en bas) de la page ouvre quatre fenêtres depuis n'importe quelle page :
- **Convois** : votre part du jour et la chaîne de l'alliance, comme sur la page Commerce. Une pastille donne le
  nombre de demandes de part ouvertes. En tête, **votre part du jour** (chaîne de l'alliance) : la production de bois de l'alliance
  (terrain de chasse × 48 par jour) est partagée en parts égales. Un receveur demande sa part en un clic (limitée à la
  place libre de son entrepôt), une fois par jour (heure de Paris) ; un donneur voit ce qu'il doit envoyer et ce qu'il a
  déjà envoyé aujourd'hui pour la chaîne, et « Livrer » ne propose pas plus que le reste de sa part. Seules les demandes
  faites par « Demander ma part » font partie de la chaîne : une autre demande (pommes, bois pour une construction…)
  n'est pas affichée. La part de chaque membre est affichée sous le bloc, avec un bouton « Livrer » pour envoyer directement
  sa part à un membre qui ne l'a pas demandée ni reçue aujourd'hui (utile pour ceux qui n'ont pas l'extension). Une
  livraison directe est notée sur le forum, dans le sujet « Chaîne : livraisons directes » du jour : les autres donneurs ne
  livrent que ce qui manque, et le receveur ne demande que le reste de sa part. L'onglet Chaîne de la Synthèse les liste
  toutes : expéditeur, destinataire, bois et arrivée. Elles comptent dans le
  bois envoyé aujourd'hui par l'expéditeur, même envoyées depuis un autre appareil.
  Seul le bois compte, et la part de la colonie d'un membre colonisé n'est pas reportée.
- **Armée** : armée complète (terrain, dôme, loge, chasses, attaques) et sorties en cours.
- **Historique TDC** : terrain actuel, variation sur 24 heures, 7 et 30 jours, derniers événements.
- **Préférences** : alliance (section des convois, rappel des demandes), apparence (position et affichage du bandeau, couleurs, effet
  d'ouverture des fenêtres), export et import des données.

### Pages du jeu ###
- **Compte+** : boîte « Alliance » à part, sous la boîte Compte+ du jeu : liste des membres (état, portée d'attaque
  et de défense), arrêtée au bas de la fenêtre et qui défile, suivie du rappel des demandes de convois. Sans Compte+, l'extension recrée la boîte : pontes, constructions, recherches,
  attaques, convois et chasses en cours, relevés au passage sur les pages du jeu.
- **Synthèse** de la fourmilière (ressources, reine, constructions, recherches, armée, historique TDC, chaîne), par l'entrée
  « Synthèse » ajoutée au menu « Fourmilière » du jeu. Elle s'ouvre sur `fourmiliere.php#o_synthese` (onglets
  `#o_armee`, `#o_historique` et `#o_chaine`) ; sans ce marqueur, la page « Ma Fourmilière » du jeu reste telle quelle.
  L'onglet **Chaîne** suit les livraisons de la chaîne d'après le forum (lecture seule) : convois en route, demandes de
  part ouvertes, et historique sur 7, 14 ou 30 jours (bois livré par jour, envoyé et reçu par vous, détail des convois).
- **Historique TDC** : lecture des rapports de la messagerie (attaques, invasions, butins, chasses, rébellions),
  graphique d'évolution, statistiques et filtres ; historique conservé sans limite, uniquement sur votre ordinateur.
- **Armée** : colonnes « En chasse », « En attaque » et « Total » ajoutées au tableau du jeu, et sorties en cours
  sous le tableau. La composition et le lieu de chaque sortie sont retenus à l'envoi (formulaire du jeu ou outil
  tiers) ; ils sont aussi lus dans la ligne que le jeu affiche, même pour une sortie lancée depuis un autre appareil
  ou avant l'installation : toujours pour une attaque (page Armée), avec le Compte+ pour une chasse (page Ressources).
  Les renforts en route (armée rappelée d'une colonie) comptent dans la colonne « En attaque » : leur composition est
  relevée sur la page Colonies au clic sur « Rappeler l'armée », sinon elle se saisit à la main.
  Une armée stationnée dans une de vos colonies compte aussi : colonne « En colonie », lue sur la page Colonies.

### Vos données et le jeu ###
- **Rien ne quitte votre navigateur**, sauf les demandes de convois, écrites sur le forum de votre alliance.
- **Section des convois créée automatiquement** : si vous êtes administrateur du forum de l'alliance et qu'il n'a
  pas encore de section « Convois Allianzzz », elle est créée (une seule fois) quand vous ouvrez le forum.
- **Effacer vos données** : désinstaller l'extension efface son propre stockage ; le reste (membres, sorties,
  préférences, copie de l'API) est rangé dans le stockage du site fourmizzz.fr et s'efface avec les données du site.
- **Données publiques** : les profils et les alliances viennent de l'[API officielle de Fourmizzz](https://www.fourmizzz.fr/developer.php),
  consultée au plus une fois par heure, avec une copie locale téléchargée une fois par publication.
- **Aucune action de jeu automatique** : « Livrer » remplit le formulaire de convoi du jeu, et le convoi ne part
  qu'à votre clic. Les seuls envois de l'extension sont les messages du forum des convois.
- **Respect du serveur** : toutes les requêtes vers les pages du jeu passent par une file d'attente unique
  (`RequeteJeu`) qui impose au moins 2 secondes entre deux appels consécutifs. L'API publique, consultée
  indépendamment, est appelée au plus une fois par heure conformément aux recommandations officielles.
- **Avancement réel** : pendant un chargement, les fenêtres Convois, Armée et Historique TDC affichent le nombre de
  requêtes terminées sur celles prévues (`Progression`), sans aucune requête de plus.

## Organisation du code ##

Pas de bundler : les scripts sont chargés dans l'ordre du `manifest.json` et partagent un même espace global.

| Dossier | Contenu |
|---|---|
| `js/lib/` | bibliothèques (jQuery, Chart.js, moment, numeral) |
| `js/donnees/` | constantes du jeu (`constantes.js`), effets des constructions par niveau (`couts.js`) |
| `js/commun/` | outils partagés : `Donnees` (stockage), `Texte`, `Temps`, `Dom`, `Interface` (notifications, infobulles, autocomplétion, onglets, déplacement et effets des boîtes), `Jeu` (lecture de la page du jeu) |
| `js/modele/` | objets du jeu : joueur, alliance, armée, combat, préférence, demande de convoi |
| `js/service/` | lecture et enregistrement : file d'attente des requêtes (`RequeteJeu`), API du jeu, forum d'alliance, messagerie, historiques, troupes dehors, synthèse |
| `js/vue/` | affichages partagés par plusieurs pages : armée, historique TDC, graphiques (`Graphique`, seul fichier qui appelle Chart.js), entrée de menu « Synthèse » |
| `js/boite/` | fenêtres ouvertes depuis le bandeau, et boîte Compte+ |
| `js/page/` | enrichissement de chaque page du jeu (une classe par page) |
| `js/content.js` | démarrage et table des routes (page du jeu → classe de page) |
| `css/` | `allianzzz.css` (rangée en sections, avec un sommaire en tête), `historique.css`, `armee.css` |
| `tests/` | tests automatiques (Node.js et jsdom), hors des paquets de l'extension |
| `outils/` | production des paquets Chrome et Firefox, et de la page de confidentialité du site, hors des paquets de l'extension |
| `site/` | site officiel <https://allianzzz.fr> (pages HTML et Caddy), hors des paquets ; après une modification de `CONFIDENTIALITE.md`, lancer `node outils/page-confidentialite.js` |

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
