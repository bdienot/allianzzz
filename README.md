# Allianzzz

Allianzzz est une extension Chrome et Firefox pour le jeu [Fourmizzz](https://www.fourmizzz.fr). 

Elle ajoute au jeu des outils pour jouer en alliance : membres de l'alliance sous la boîte Compte+, suivi des convois de bois.

Elle ajoute également des fonctionnalités pratiques pour le joueur : suivi de l'armée en chasse et en attaque, historique du terrain de chasse (TDC), synthèse de la fourmilière. 

Version actuelle : **1.0.6**.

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

### Convois de l'alliance ###
La production de bois de l'alliance (terrain de chasse × 48 par jour) est partagée en parts égales : chaque membre a une
part du jour à recevoir ou à envoyer. Il n'y a pas de demande : seules les livraisons comptent, au jour de leur arrivée
(heure de Paris). La part est indicative ; tout ce qui est livré est compté, en dessous ou au-dessus.
- **Tableau de la chaîne** (page Convois et boîte Convois) : pour chaque membre, sa part, la place libre et le total de son entrepôt,
  le bois reçu aujourd'hui, les convois en route (bois, heure d'arrivée, expéditeur) et ce qu'il est encore utile de livrer.
- **À livrer** : ce qui manque à la part, sans dépasser la place libre, une fois déduit tout ce qui est en route, même pour
  demain. La place est inconnue pour un joueur sans l'extension : seule sa part théorique est affichée, sans montant à livrer.
- **« Livrer »** relit le forum, puis remplit le formulaire du jeu selon votre stock et vos ouvrières ; vous lancez le convoi.
- **Convois repérés** : avec l'extension, l'expéditeur note chaque convoi envoyé à un membre, avec ou sans « Livrer » ; le
  destinataire note ceux que son expéditeur n'a pas notés, en route (page Convois, « Vous allez recevoir … ») ou reçus
  (messages du jeu, relus au plus toutes les 2 minutes, sur 6 jours). Vu des deux côtés, un convoi ne compte qu'une
  fois. Seul un convoi entre deux joueurs sans l'extension reste invisible.
- **Corrections** : un convoi annulé est retiré ; si la quantité reçue diffère de celle notée, la quantité reçue la remplace.
- **Historique des convois** (7, 14 ou 30 jours) : un tableau par jour d'arrivée, avec le total de chaque destinataire et de
  chaque expéditeur. La nourriture y figure, sans compter dans la part. Chaque jour se replie ou se déplie d'un clic sur
  sa date ; seuls les jours qui ont un convoi en route sont dépliés d'office.
- **Rappel** des membres à livrer et des convois en route vers vous, sous les membres de l'alliance et en pastille sur l'icône
  Convois (forum relu au plus tous les quarts d'heure).
- **Limites** : seul le bois est partagé, et la part de la colonie d'un membre colonisé n'est pas reportée.

Tout est rangé sur le forum de l'alliance, dans la section visible « Convois Allianzzz » :
- **Un sujet épinglé, « \*\*\* STOCKAGE \*\*\* »** : son premier message présente le sujet ; viennent ensuite une réponse par joueur, avec la place libre et la capacité de ses entrepôts de
  bois et de pommes. Son extension modifie ce message, depuis n'importe quelle page du jeu, dès qu'une place libre change d'au moins 1 % (deux
  minutes au moins entre deux modifications) ; la production et
  les convois arrivés depuis sont déduits par les autres, et la place n'est plus utilisée après 24 heures.
- **Un journal par semaine**, « Livraisons du 28/12/2026 au 03/01/2027 » : un message par convoi, jamais modifié. Avant d'en
  créer un, l'extension renomme un de vos anciens sujets clos ; son contenu est gardé et le titre commence à son plus ancien convoi.
  Ne supprimez pas ces sujets : ils sont l'historique.
- **Versions précédentes** : les convois de leurs demandes sont encore lus. Une demande restée ouverte est close par
  l'extension de son auteur.
- **Création de la section** : automatique, par l'extension du premier administrateur du forum qui ouvre le forum.

### Bandeau d'icônes ###
Le bandeau à droite (ou en bas) de la page ouvre quatre fenêtres depuis n'importe quelle page, et mène à la Synthèse :
- **Convois** : votre part du jour et la chaîne de l'alliance, comme sur la page Convois. « Livrer » ouvre la page Convois avec
  le formulaire rempli. Une pastille additionne les membres à livrer et les convois en route vers vous.
- **Armée** : armée complète (terrain, dôme, loge, chasses, attaques) et sorties en cours.
- **Historique TDC** : terrain actuel, variation sur 24 heures, 7 et 30 jours, derniers événements.
- **Synthèse** : lien vers la page de synthèse de la fourmilière (la même que l'entrée « Synthèse » du menu Fourmilière).
- **Préférences** : alliance (section des convois, rappel des convois), apparence (position et affichage du bandeau, couleurs, effet
  d'ouverture des fenêtres), export et import des données.

### Pages du jeu ###
- **Compte+** : boîte « Alliance » à part, sous la boîte Compte+ du jeu : liste des membres (état, portée d'attaque
  et de défense), arrêtée au bas de la fenêtre et qui défile, suivie du rappel des convois. La liste est relue en
  arrière-plan toutes les dix minutes, et tout de suite quand vous ouvrez la page Membres ; votre terrain et les portées
  sont ceux de l'instant. Chaque membre a sa tuile : une enveloppe pour lui écrire, son terrain en notation courte,
  ses niveaux de technologie et de fourmilière, et ses entrepôts de bois et de nourriture s'il a publié son stockage
  (« ancienne » au-delà de 24 heures). Sans Compte+, l'extension recrée la boîte : pontes, constructions, recherches,
  attaques, convois et chasses en cours, relevés au passage sur les pages du jeu.
- **Synthèse** de la fourmilière (ressources, reine, constructions, recherches, armée, historique TDC, chaîne), par l'entrée
  « Synthèse » ajoutée au menu « Fourmilière » du jeu. Elle s'ouvre sur `fourmiliere.php#o_synthese` (onglets
  `#o_armee`, `#o_historique` et `#o_chaine`) ; sans ce marqueur, la page « Ma Fourmilière » du jeu reste telle quelle.
  L'onglet **Convois** suit les convois de l'alliance d'après le forum (lecture seule) : convois en route, historique sur 7, 14
  ou 30 jours (un clic sur un jour déplie ses convois dans le tableau), et bois reçu par un joueur, mois par mois et par expéditeur (un mois terminé n'est lu qu'une fois).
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
- **Rien ne quitte votre navigateur**, sauf les convois de l'alliance et la place libre de vos entrepôts, écrits sur le forum de votre alliance.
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
- **Avancement réel** : pendant un chargement, les fenêtres Convois, Armée et Historique TDC et les onglets de la synthèse affichent le nombre de
  requêtes terminées sur celles prévues (`Progression`), sans aucune requête de plus.
- **Téléphone** : sous 656 px de large (seuil du jeu), les fenêtres prennent la largeur de l'écran et les tableaux passent en tuiles (celui de l'armée reste un tableau, resserré)
  (`css/mobile.css`). Sur téléphone, l'extension ne s'installe que dans Firefox pour Android.
- **Affichage immédiat** : les fenêtres Convois et Armée et la page Convois montrent dès l'ouverture les derniers chiffres
  connus du navigateur, signalés comme tels, puis les corrigent sur place une fois le jeu et le forum lus.

## Organisation du code ##

Pas de bundler : les scripts sont chargés dans l'ordre du `manifest.json` et partagent un même espace global.

| Dossier | Contenu |
|---|---|
| `js/lib/` | bibliothèques (jQuery, Chart.js, moment, numeral) |
| `js/donnees/` | constantes du jeu (`constantes.js`), effets des constructions par niveau (`couts.js`) |
| `js/commun/` | outils partagés : `Donnees` (stockage), `Texte`, `Temps`, `Dom`, `Interface` (notifications, infobulles, autocomplétion, onglets, déplacement et effets des boîtes), `Jeu` (lecture de la page du jeu) |
| `js/modele/` | objets du jeu : joueur, alliance, armée, combat, préférence, messages des convois |
| `js/service/` | lecture et enregistrement : file d'attente des requêtes (`RequeteJeu`), API du jeu, forum d'alliance, messagerie, historiques, troupes dehors, synthèse |
| `js/vue/` | affichages partagés par plusieurs pages : armée, historique TDC, graphiques (`Graphique`, seul fichier qui appelle Chart.js), entrée de menu « Synthèse » |
| `js/boite/` | fenêtres ouvertes depuis le bandeau, et boîte Compte+ |
| `js/page/` | enrichissement de chaque page du jeu (une classe par page) |
| `js/content.js` | démarrage et table des routes (page du jeu → classe de page) |
| `css/` | `allianzzz.css` (rangée en sections, avec un sommaire en tête), `historique.css`, `armee.css`, `tableaux.css` (présentation commune des tableaux), `mobile.css` |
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
| `numeral.js`, `numeral-locale-fr.js` | Numeral.js | 2.0.6 | MIT |
| `chart.min.js` | Chart.js | 4.6.3 | MIT |

Chart.js n'est chargé que sur la page de synthèse (`fourmiliere.php`), la seule à dessiner des graphiques : il a sa
propre entrée dans `content_scripts` du manifeste, avec `js/compat.js`. Les autres pages du jeu ne le lisent pas.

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
