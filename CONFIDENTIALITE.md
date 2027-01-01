# Politique de confidentialité d'Allianzzz

Dernière mise à jour : 28 décembre 2026

Allianzzz est une extension Chrome et Firefox pour le jeu Fourmizzz. Cette page décrit les données qu'elle utilise
et ce qu'elle en fait.

## En bref

- Allianzzz ne collecte aucune donnée pour son auteur ni pour un tiers.
- Ce qu'elle retient reste dans votre navigateur, sauf le suivi des convois de l'alliance et la place libre de vos
  entrepôts, écrits sur le forum de votre alliance, dans le jeu.
- Elle ne communique qu'avec les serveurs du jeu (`*.fourmizzz.fr`).
- Elle ne contient ni publicité, ni outil de mesure d'audience, ni traceur.

## Données lues

L'extension agit uniquement sur les pages `https://*.fourmizzz.fr`. Pour fonctionner, elle lit dans ces pages :

- les informations de votre compte de jeu : pseudo, alliance, terrain, armée, ressources, ponte de la reine,
  constructions et recherches (niveaux et évolutions en cours) ;
- les troupes stationnées dans vos colonies (page Colonies) ;
- la liste des membres de votre alliance (pseudo, rang, terrain, activité) ;
- les rapports de combat et de chasse de votre messagerie de jeu, pour l'historique du terrain de chasse ;
- les messages « Convoi reçu » de votre messagerie de jeu (expéditeur, quantités, heure), quand vous ouvrez la page
  Convois du jeu ou la fenêtre Convois ;
- les convois en cours de la page Convois (joueur, quantités, durée) ;
- les sujets de la section « Convois Allianzzz » du forum de votre alliance ;
- les exports publics de l'API de Fourmizzz (classements des joueurs et des alliances).

Elle observe aussi les requêtes d'envoi de chasses et d'attaques vers `AcquerirTerrain.php` et `ennemie.php` sur
`*.fourmizzz.fr`, pour retenir les troupes envoyées : composition, et selon l'envoi la surface chassée ou la cible et
le lieu attaqué. Ces requêtes ne sont ni bloquées ni modifiées, et ce relevé est effacé au bout d'une heure. Quand vous
cliquez sur « Rappeler l'armée » (page Colonies), elle retient aussi les troupes affichées, qui restent dans votre
navigateur.

## Données conservées

Les données sont conservées dans votre navigateur, à deux endroits :

- le stockage de l'extension : historique du terrain de chasse, historique de l'armée, envois de troupes de la
  dernière heure, et un identifiant tiré au hasard qui sert seulement à reconnaître une réinstallation ;
- le stockage du site du jeu (`*.fourmizzz.fr`) : votre profil de jeu (coordonnées, niveaux, alliance), les
  évolutions en cours (ponte, constructions, recherches, convois), les troupes en sortie, les membres de l'alliance,
  les préférences, les conversations, sujets des convois et convois reçus déjà lus, et une copie des exports publics de l'API du
  jeu. Quelques pages lues récemment sont aussi gardées le temps de la session du navigateur.

En dehors de ce qui est décrit ci-dessous, elles ne quittent pas votre ordinateur, sauf si vous les exportez vous-même dans un fichier depuis les Préférences.

Pour les effacer entièrement :

1. désinstallez l'extension : le navigateur supprime alors le stockage de l'extension ;
2. effacez les données du site fourmizzz.fr. Attention : cela vous déconnecte aussi du jeu.
   - Dans Chrome : Paramètres → Confidentialité et sécurité → Paramètres des sites → Afficher les autorisations et
     les données stockées sur les sites, puis supprimez `fourmizzz.fr`.
   - Dans Firefox : Paramètres → Vie privée et sécurité → Cookies et données de sites → Gérer les données…, puis
     supprimez `fourmizzz.fr`.

## Données envoyées

L'extension n'envoie des données qu'aux serveurs du jeu :

- automatiquement, elle écrit sur le forum de votre alliance :
  - **la place libre et la capacité de vos entrepôts de bois et de pommes**, avec l'heure et la version de l'extension, dans votre message du sujet
    « *** STOCKAGE *** », modifié quand elles changent, depuis n'importe quelle page du jeu (le premier message de ce
    sujet, écrit par l'extension du joueur qui le crée, ne contient qu'un texte de présentation) ;
  - **les convois entre vous et les membres de votre alliance**, quand vous ouvrez la page Convois ou la fenêtre Convois : ceux que vous avez envoyés, et ceux qui sont en route vers
    vous ou reçus et que leur expéditeur n'a pas notés. L'expéditeur, le destinataire, les quantités et l'heure d'arrivée
    sont écrits dans le journal de la semaine, qui peut être un de vos anciens sujets de cette section, renommé. Un convoi
    annulé, ou reçu avec une autre quantité, est retiré par un message ;
  - la clôture des demandes de convoi que vous aviez ouvertes avec une version précédente ;
- une seule fois, automatiquement : si vous êtes administrateur du forum de votre alliance et qu'il n'a pas encore de
  section « Convois Allianzzz », l'extension la crée quand vous ouvrez le forum.

Ces messages sont visibles par les membres de votre alliance, comme tout message du forum. Les autres requêtes de
l'extension au jeu ne font que lire des pages (armée, ressources, reine, constructions, laboratoire, membres,
messagerie, forum) et l'API publique du jeu.

Toutes les requêtes vers les pages du jeu passent par une file d'attente unique qui impose au moins 2 secondes
entre deux appels consécutifs, afin de ne pas surcharger les serveurs du jeu. L'API publique est consultée au plus
une fois par heure, conformément aux recommandations officielles.

Aucune donnée n'est vendue, transmise ou partagée avec qui que ce soit d'autre, ni utilisée à d'autres fins que les
fonctions de l'extension.

## Contact

Pour toute question : <https://github.com/bdienot/allianzzz/issues>.

Allianzzz est une extension indépendante, sans lien avec l'éditeur de Fourmizzz.
