# Mode d'emploi — Star Blind Box (widget StreamElements)

Star Blind Box est un widget StreamElements pour Twitch. Les viewers ouvrent des boîtes mystère pour collectionner 12 étoiles.

- Les boîtes se gagnent avec une commande du chat, un follow, un sub, des bits, des tips, des points de chaîne ou un raid.
- Chaque boîte donne une étoile au hasard. Les collections restent d'un live à l'autre.
- Les viewers peuvent échanger, offrir ou fusionner leurs doublons, et parier une étoile.
- Un objectif communautaire et une happy hour font participer tout le chat.

## Commandes viewers

Les commandes se tapent dans le chat Twitch. Le nom de chaque commande peut être changé dans les réglages.

| Commande | Ce qu'elle fait |
| --- | --- |
| `!starbox` | Ouvre une boîte (délai d'une minute par défaut) |
| `!stars` | Affiche sa collection, et ce qui manque |
| `!stars @pseudo` | Affiche la collection d'un autre viewer |
| `!who 7` | Dit qui possède l'étoile n°7 |
| `!trade @pseudo 7` | Demande l'étoile n°7 à quelqu'un, avec un doublon proposé en échange |
| `!trade 3 7` | Offre son étoile n°3 contre la n°7, ouvert à tous |
| `!accept` / `!decline` | Accepte ou refuse un échange |
| `!trade cancel` | Annule son offre |
| `!gift @pseudo 3` | Offre une étoile sans rien en retour |
| `!fuse` | Fusionne 4 exemplaires (3 + 1 gardé) en une étoile de rareté supérieure |
| `!bet 3` | Mise un exemplaire de l'étoile n°3 : gagné, une boîte bonus ; perdu, l'étoile est perdue |
| `!top` | Affiche le classement des collectionneurs |
| `!starhelp` | Affiche l'aide (`!starhelp trade`, `fuse`, `bet`, `gift`) |

Les modérateurs ont en plus `!givebox @pseudo 3`, `!resetstars @pseudo` et `!happyhour 10`. Seul le streamer peut faire `!resetstars all`.

## Les 12 étoiles

Noms et couleurs par défaut. Le streamer peut les renommer et changer les couleurs dans les réglages.

| N° | Nom | Couleur | Rareté |
| --- | --- | --- | --- |
| 1 | Ruby Star | rouge | Common |
| 2 | Tangerine Star | orange | Common |
| 3 | Lemon Star | jaune | Common |
| 4 | Lime Star | vert clair | Common |
| 5 | Mint Star | menthe | Common |
| 6 | Sky Star | bleu ciel | Common |
| 7 | Ocean Star | bleu | Rare |
| 8 | Indigo Star | indigo | Rare |
| 9 | Violet Star | violet | Rare |
| 10 | Rose Star | rose | Epic |
| 11 | Pearl Star | blanc perlé | Epic |
| 12 | Gold Star | or | Legendary |

Les raretés sont tirées au sort selon les taux du widget (Common 60 %, Rare 25 %, Epic 12 %, Legendary 3 % par défaut). Une Epic ou plus est garantie au bout de 15 boîtes sans en avoir eu une.

## Installation dans StreamElements et OBS

Il faut un compte StreamElements relié à la chaîne Twitch.

1. Dans StreamElements, va dans **Overlays**, puis **New overlay**. Choisis une taille de 1920 × 1080.
2. Clique sur **+**, puis **Static / Custom**, puis **Custom widget**, puis **Open Editor**.
3. Colle chaque fichier dans l'onglet correspondant : HTML (`widget.html`), CSS (`widget.css`), JS (`widget.js`), FIELDS (`fields.json`), DATA (`data.json`).
4. Clique sur **Done**.
5. Optionnel, pour que le bot écrive dans le chat : dans la section 8 des réglages, coche **Bot replies in chat**, puis colle le JWT token. Il se trouve dans **Account > Channels > Show secrets**.
6. Copie le lien de l'overlay depuis StreamElements.
7. Dans OBS, ajoute une source **Navigateur**, colle le lien, et mets 1920 de largeur et 1080 de hauteur.

Les noms exacts des boutons peuvent changer selon les mises à jour de StreamElements.

## Réglages utiles pour le streamer

Tous les réglages se trouvent dans le panneau de gauche de StreamElements.

| Réglage | Valeur par défaut | Groupe dans les réglages |
| --- | --- | --- |
| Position de la carte d'ouverture | Bas à droite | 9. Look |
| Taille de la carte | 55 % (taille d'une alerte) | 9. Look |
| Position du bandeau (objectif, vitrine, happy hour) | Haut à gauche | 6. Community goal, happy hour, showcase |
| Taille du bandeau | 100 % | 6. Community goal, happy hour, showcase |
| Objectif communautaire | 500 boîtes, à redéfinir | 6. Community goal, happy hour, showcase |
| Afficher la collection à l'écran | Oui | 4. Viewer commands |
| Délai de la commande `!starbox` | 60 secondes | 1. Box triggers |

La carte d'ouverture peut aller au centre, mais seulement pour les gros moments. Un coin laisse le jeu visible. Pour cacher un élément, décoche son réglage à l'affichage.

## Tester avant le live

Le simulateur (`simulator ... .html`) se lance dans Chrome, sans compte StreamElements ni OBS. Il simule le chat, les commandes et les réponses du bot. Dans StreamElements, la section 12 contient des boutons de test.

Ce qui n'a **pas encore été testé** en conditions réelles :

- L'installation dans StreamElements, sans erreur, avec les 12 sections de réglages.
- Les boutons de la section 12.
- Les vrais événements Twitch : follow, sub, sub offert, bits, tip, raid.
- Les commandes depuis un vrai chat, selon le rôle (viewer, sub, VIP, modérateur, streamer).
- La sauvegarde des collections après rechargement de l'overlay.
- L'envoi des messages du bot avec le JWT.
- Les points de chaîne, qui demandent un texte au viewer.
- Le rendu dans OBS : taille, position, polices, sons.
- YouTube et Kick : les événements peuvent différer de ceux de Twitch.
- La charge : beaucoup de viewers et de boîtes en même temps. Le stockage de StreamElements a une taille limitée.

Pour un bug, noter les étapes pour le reproduire et une capture d'écran.

## Fichiers

| Fichier | Sert à | Onglet StreamElements |
| --- | --- | --- |
| `widget.html` | Structure du widget | HTML |
| `widget.css` | Apparence | CSS |
| `widget.js` | Logique du jeu | JS |
| `fields.json` | Réglages affichés dans StreamElements | FIELDS |
| `data.json` | Données de départ (vide) | DATA |
| `simulator ... .html` | Test dans Chrome, sans StreamElements | aucun |
| `LISEZ-MOI ... .docx` | Notes techniques du développeur | aucun |
