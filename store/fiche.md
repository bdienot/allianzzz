# Fiches des boutiques

Textes à copier dans le tableau de bord développeur de la Chrome Web Store ; la description sert aussi à la fiche Firefox
(addons.mozilla.org, voir la fin). Ce dossier n'entre pas dans le paquet.

## Fiche

**Nom** : Allianzzz

**Résumé** (132 caractères au plus, repris du manifeste) :

> Outils d'alliance pour Fourmizzz : suivi des convois de bois, suivi de l'armée, historique du terrain, synthèse de la fourmilière.

**Catégorie** : Divertissement (ou Jeux)

**Langue** : français

**Site officiel** (« URL de la page d'accueil ») : https://allianzzz.fr

**Description** :

```
Allianzzz ajoute au jeu Fourmizzz des outils pour jouer en alliance.

• Membres de l'alliance : sous la boîte Compte+, la liste des membres avec leur activité, l'alerte « Colonisé » et
  les icônes de portée (attaquable, peut vous attaquer). Un clic sur l'icône « Attaquable » ouvre l'attaque.
  Les joueurs sans Compte+ ont une boîte équivalente : pontes, constructions, recherches, chasses, attaques et convois
  en cours.
• Convois de l'alliance : la part de bois de chaque membre, la place libre de son entrepôt, les livraisons en route et
  l'historique jour par jour. Le suivi est partagé sur le forum de votre alliance : l'extension y écrit d'elle-même la
  place libre et la capacité de vos entrepôts, et les convois que vous échangez avec les membres.
• Armée : sur la page Armée, les troupes en chasse, en attaque et en colonie, le total par unité et les sorties en
  cours avec leur composition, leur cible et leur lieu.
• Historique du terrain de chasse : vos gains et pertes de terrain relevés dans vos rapports, en tableau et en
  graphique.
• Synthèse de la fourmilière : l'essentiel de votre compte sur une seule page.

En dehors de ce suivi des convois sur le forum de l'alliance, vos données restent dans votre navigateur : l'extension
ne communique qu'avec les serveurs du jeu et n'envoie rien à des tiers. Vous pouvez les exporter et les importer depuis les Préférences.

Allianzzz est une extension indépendante, sans lien avec l'éditeur de Fourmizzz.
Code source (licence GPL v3) : https://github.com/bdienot/allianzzz
```

**Site web** : https://allianzzz.fr

**Assistance** : https://github.com/bdienot/allianzzz/issues

## Images à fournir

- **Icône 128 × 128** : `images/icons/icon128.png`.
- **Captures d'écran** (1280 × 800), dans `store/images/`, à envoyer dans cet ordre :
  1. `1-convois.png` : la chaîne de l'alliance, avec la place libre et le bouton Livrer
  2. `2-historique-convois.png` : l'historique des convois jour par jour
  3. `3-armee.png` : la page Armée complétée
  4. `4-terrain.png` : l'évolution du terrain de chasse
  5. `5-membres-synthese.png` : la liste des membres et la Synthèse
- **Petite image promotionnelle** (440 × 280) : `store/images/promo-440x280.png`.

Captures de la version 1.0.5. Les pseudos et l'alliance y sont remplacés ; les chiffres sont ceux du jeu. Retirez les
anciennes captures : elles montrent l'ancienne présentation des tableaux.

## Onglet « Pratiques de confidentialité »

**Objectif unique** :

> Aider les joueurs de Fourmizzz à jouer en alliance : suivi des membres, suivi des convois, suivi de l'armée,
> historique du terrain de chasse et synthèse du compte, directement dans les pages du jeu.

**Justification des permissions** :

| Permission | Justification |
|---|---|
| `storage` | Conserver dans le stockage de l'extension l'historique du terrain de chasse, l'historique de l'armée et les envois de la dernière heure (les troupes en sortie et les préférences sont rangées dans le stockage du site du jeu). |
| `unlimitedStorage` | L'historique du terrain de chasse et celui de l'armée grandissent avec le temps (plusieurs serveurs, plusieurs mois) et dépassent la limite de 10 Mo du stockage de l'extension. |
| `webRequest` | Observer, sans les bloquer ni les modifier, les envois de chasses et d'attaques vers AcquerirTerrain.php et ennemie.php sur *.fourmizzz.fr, pour retenir la composition des troupes envoyées : le jeu ne l'affiche jamais pour les chasses. |
| Accès à `https://*.fourmizzz.fr/*` | L'extension ajoute ses outils aux pages du jeu. Elle lit les pages du jeu (armée, colonies, ressources, commerce, membres, messagerie dont les messages « Convoi reçu », forum de l'alliance) et l'API publique du jeu. Elle écrit sur le forum de l'alliance du joueur : automatiquement, la place libre et la capacité de ses entrepôts de bois et de pommes, et les convois envoyés, en route ou reçus entre lui et les membres de son alliance. Elle n'agit sur aucun autre site. |

**Code distant** : Non, je n'utilise pas de code distant. Toutes les bibliothèques (jQuery, Chart.js, moment,
numeral) sont incluses dans le paquet.

**Données utilisées** : cocher seulement **Contenu du site Web** (les pages du jeu lues pour fonctionner : armée,
rapports, membres, forum de l'alliance). Ces données restent dans le navigateur, sauf le suivi des convois écrit sur le
forum de l'alliance du joueur, dans le jeu. Rien n'est envoyé à l'auteur ni à un tiers.

**Engagements** : cocher les trois.

- Je ne vends ni ne transfère les données des utilisateurs à des tiers, en dehors des cas d'utilisation approuvés.
- Je n'utilise ni ne transfère les données des utilisateurs à des fins sans rapport avec l'objectif unique de
  l'élément.
- Je n'utilise ni ne transfère les données des utilisateurs pour déterminer leur solvabilité ou à des fins de prêt.

**Règles de confidentialité (URL)** : https://allianzzz.fr/confidentialite

## Firefox (addons.mozilla.org)

**Code source à fournir** : Non. Le code n'est ni compilé ni minifié ; seules les bibliothèques incluses le sont.

**Notes pour les relecteurs** :

> The innerHTML warnings in js/commun/Interface.js concern toasts and tooltips. Player names and error messages shown there
> are escaped with Texte.echapper(). The other two warnings come from the bundled, unmodified jQuery library. The extension
> only runs on *.fourmizzz.fr and requires a game account. It reads game pages and posts convoy tracking messages on the
> player's own alliance forum; nothing is sent to third parties.

**Notes de la version 1.0.6** :

> - Bandeau : une icône ouvre la Synthèse, juste avant les Préférences.
> - Convois : dans l'historique, chaque jour se replie ou se déplie d'un clic sur sa date ; les jours qui ont un convoi en
>   route restent dépliés.
> - Synthèse : les onglets s'appellent « TDC » et « Convois » ; le détail d'un jour se déplie dans le tableau des jours.
> - Forum : le premier message du sujet « STOCKAGE » présente le sujet ; le stockage de chaque joueur est dans sa réponse.
> - Pages plus légères : le module de graphiques n'est chargé que sur la Synthèse.
> - Convois : un clic sur « Actualiser » ne retire plus du forum un convoi bien réel ; une annulation est toujours publiée.
> - Chasse sans Compte+ : un clic ne peut plus la lancer deux fois.
> - Synthèse : une page du jeu illisible n'efface plus les données déjà connues.
> - Requêtes au jeu : deux onglets ne l'interrogent plus en même temps.

**Notes de la version 1.0.5** :

> - Synthèse : les données connues s'affichent tout de suite, avec une barre de progression détaillée pendant la mise à jour,
>   dans chaque onglet.
> - Tableaux : même présentation partout, sur le modèle du tableau des convois de l'alliance.
> - Convois : la quantité est dans le bouton, par exemple « Livrer 113k », et la colonne s'appelle « Place libre / capacité ».
> - Armée : les colonnes Chasse, Attaque et Colonie sont toujours affichées, et le tableau s'ajuste à la largeur de l'écran,
>   téléphone compris.
> - Téléphone : tuiles des convois plus lisibles, avec le nom du joueur en plus gros.
> - Journal de l'armée : les unités d'élite des rapports de combat sont lues correctement.
> - Entrepôts : une construction ou une recherche annulée n'est plus comptée comme terminée.
> - Historique du terrain : un rapport lu est enregistré tout de suite, même si vous changez de page.
> - La barre de droite ne recouvre plus la page Commerce ni la synthèse.

**Notes de la version 1.0.4** :

> - Convois : plus de montant ni de bouton « Livrer » quand la place libre d'un membre est inconnue, pour ne pas envoyer du
>   bois qui serait perdu. Seule sa part théorique est affichée.
> - Convois : l'heure d'arrivée est la bonne. Un convoi n'est plus annoncé reçu trop tôt, ni compté deux fois.
> - Tableau des convois : la place libre est affichée avec la taille de l'entrepôt, par exemple 28k / 39k.
> - Stockage : la place de vos entrepôts est publiée plus vite après l'installation, depuis n'importe quelle page du jeu.
> - Téléphone : les tableaux des convois, de l'armée et de la synthèse sont présentés en tuiles, sans nombre coupé.
> - Entrepôt agrandi : sa nouvelle taille est reconnue sans repasser par la page Construction.
> - Forum : message de stockage plus court, avec la version de l'extension utilisée.

**Notes de la version 1.0.3** :

> - Firefox : l'armée s'affiche de nouveau, et les historiques et les convois reçus sont bien enregistrés.
> - Convois annulés : l'annulation n'est publiée qu'une fois sur le forum, et un convoi renvoyé aussitôt est bien noté.
> - Fenêtres Convois et Armée : les derniers chiffres connus s'affichent dès l'ouverture, puis se mettent à jour sur place.
> - Téléphone (Firefox pour Android) : fenêtres et tableaux adaptés à l'écran.

**Notes de la version 1.0.2** :

> - Convois simplifiés : plus de demandes. Chaque joueur équipé affiche la place libre de son entrepôt, et le tableau indique
>   ce qu'il est utile de livrer à chacun. Toute l'alliance doit passer à la version 1.0.2.
> - Tous les convois entre membres repérés par l'extension sont comptés, au jour de leur arrivée.
> - Historique : un tableau par jour, avec les totaux par destinataire et par expéditeur.
> - Forum : un sujet épinglé « STOCKAGE » où chaque joueur équipé a son message (capacité et place libre de ses entrepôts de
>   bois et de pommes), et un seul sujet de livraisons par semaine.
> - La place libre se met à jour d'elle-même pendant que vous jouez, sur toutes les pages du jeu.

**Notes de la version 1.0.1** :

> - Forum : chaque joueur a maintenant un seul sujet par mois pour ses demandes de bois, avec un titre tenu à jour. Toute
>   l'alliance doit passer à la version 1.0.1 pour voir les nouvelles demandes.
> - Bilan de fin de mois : bois reçu en tout et par expéditeur.
> - Synthèse, onglet Chaîne : historique des convois reçus par un joueur, mois par mois.
> - Un second convoi en route est noté même si la demande est déjà couverte ou close.
> - Fenêtres Convois, Armée et Historique TDC : avancement réel du chargement.
