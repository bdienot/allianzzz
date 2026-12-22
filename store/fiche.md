# Fiche de la Chrome Web Store

Textes à copier dans le tableau de bord développeur de la Chrome Web Store. Ce dossier n'entre pas dans le paquet.

## Fiche

**Nom** : Allianzzz

**Résumé** (132 caractères au plus, repris du manifeste) :

> Outils d'alliance pour Fourmizzz : demandes de convois, suivi de l'armée, historique du terrain, synthèse de la fourmilière.

**Catégorie** : Divertissement (ou Jeux)

**Langue** : français

**Description** :

```
Allianzzz ajoute au jeu Fourmizzz des outils pour jouer en alliance.

• Membres de l'alliance : sous la boîte Compte+, la liste des membres avec leur activité, l'alerte « Colonisé » et
  les icônes de portée (attaquable, peut vous attaquer). Un clic sur l'icône « Attaquable » ouvre l'attaque.
  Les joueurs sans Compte+ ont une boîte équivalente : pontes, constructions, recherches, chasses, attaques et convois
  en cours.
• Demandes de convois : publiez vos besoins en ressources sur le forum de l'alliance, suivez ce qui est livré, en
  route et restant, et clôturez la demande quand elle est remplie.
• Armée : sur la page Armée, les troupes en chasse et en attaque, le total par unité et les sorties en cours avec
  leur composition, leur cible et leur lieu.
• Historique du terrain de chasse : vos gains et pertes de terrain relevés dans vos rapports, en tableau et en
  graphique.
• Synthèse de la fourmilière : l'essentiel de votre compte sur une seule page.

Vos données restent dans votre navigateur : l'extension ne communique qu'avec les serveurs du jeu et n'envoie rien
à des tiers. Vous pouvez les exporter et les importer depuis les Préférences.

Allianzzz est une extension indépendante, sans lien avec l'éditeur de Fourmizzz.
Code source (licence GPL v3) : https://github.com/bdienot/allianzzz
```

**Site web** : https://github.com/bdienot/allianzzz

**Assistance** : https://github.com/bdienot/allianzzz/issues

## Images à fournir

- **Icône 128 × 128** : `images/icons/icon128.png`.
- **Captures d'écran** : 1280 × 800 ou 640 × 400, au moins une. Idées : la boîte Compte+ avec les membres, la page
  Armée, la fenêtre Convois, l'historique TDC, la synthèse. Masquez ou floutez les pseudos des autres joueurs.
- **Petite image promotionnelle** : 440 × 280.

## Onglet « Pratiques de confidentialité »

**Objectif unique** :

> Aider les joueurs de Fourmizzz à jouer en alliance : suivi des membres, demandes de convois, suivi de l'armée,
> historique du terrain de chasse et synthèse du compte, directement dans les pages du jeu.

**Justification des permissions** :

| Permission | Justification |
|---|---|
| `storage` | Conserver dans le stockage de l'extension l'historique du terrain de chasse, l'historique de l'armée et les envois de la dernière heure (les troupes en sortie et les préférences sont rangées dans le stockage du site du jeu). |
| `unlimitedStorage` | L'historique du terrain de chasse et celui de l'armée grandissent avec le temps (plusieurs serveurs, plusieurs mois) et dépassent la limite de 10 Mo du stockage de l'extension. |
| `webRequest` | Observer, sans les bloquer ni les modifier, les envois de chasses et d'attaques vers AcquerirTerrain.php et ennemie.php sur *.fourmizzz.fr, pour retenir la composition des troupes envoyées : le jeu ne l'affiche jamais pour les chasses. |
| Accès à `https://*.fourmizzz.fr/*` | L'extension ajoute ses outils aux pages du jeu, lit les pages du jeu (armée, membres, messagerie, forum de l'alliance) et l'API publique du jeu. Elle n'agit sur aucun autre site. |

**Code distant** : Non, je n'utilise pas de code distant. Toutes les bibliothèques (jQuery, Chart.js, moment,
numeral) sont incluses dans le paquet.

**Données utilisées** : cocher seulement **Contenu du site Web** (les pages du jeu lues pour fonctionner : armée,
rapports, membres, forum de l'alliance). Ces données restent dans le navigateur et ne sont envoyées ni à l'auteur ni à
un tiers.

**Engagements** : cocher les trois.

- Je ne vends ni ne transfère les données des utilisateurs à des tiers, en dehors des cas d'utilisation approuvés.
- Je n'utilise ni ne transfère les données des utilisateurs à des fins sans rapport avec l'objectif unique de
  l'élément.
- Je n'utilise ni ne transfère les données des utilisateurs pour déterminer leur solvabilité ou à des fins de prêt.

**Règles de confidentialité (URL)** : https://github.com/bdienot/allianzzz/blob/main/CONFIDENTIALITE.md
