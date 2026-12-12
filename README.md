# Intervention Team Builder

Outils web statiques pour **Warhammer 40k Intervention**, publiés avec GitHub Pages (lecture seule, aucun serveur).

- `index.html` : **Team Builder**. On parcourt les 98 agents et les 62 cartes d'ordre, on filtre, on compose une équipe et on l'exporte en texte.
- `editeur_maps.html` : éditeur de cartes en grille.

## Team Builder

- **Filtres agents** : recherche plein texte (nom, capacités, mots-clés), faction, coût, mots-clés (tous requis), socle, team préconstruite, équilibrage validé, capacité Leader, compatibilité avec l'équipe en cours (faction et points restants).
- **Cartes d'ordre** : filtre par moment de jeu, cartes en synergie avec les mots-clés des agents choisis, cartes utilisées par une team préconstruite.
- **Teams préconstruites** : chargement en un clic, avec ou sans les agents alternatifs.
- **Contrôle des règles** : 30 pts maximum ; au moins 2 cartes d'ordre ; ordres supplémentaires payants (1 = 2 pts, 2 = 4 pts, 3 = 8 pts) ; pas deux cartes avec le même nom de tactique ou de commandement ; une seule faction sauf agents à règle *Mercenaire*. Les doublons d'agents, l'absence de leader et les agents dont l'équilibrage n'est pas validé sont signalés en avertissement.
- **Export** : texte à copier ou fichier `.txt`. L'équipe est aussi encodée dans l'adresse de la page (bouton « Copier le lien »), rien n'est enregistré ailleurs.

### Images

Le site affiche les cartes compressées du dossier `img/` (WebP, environ 100 Ko par carte). Si une image n'y est pas, il essaie le PNG d'origine dans `output_img/`, puis affiche un message.

Correspondance des noms :

- `Agents_001` … `Agents_196` : une image par ligne de l'onglet « Agent (sans token) » dont la quantité est supérieure à 0, dans l'ordre du tableur (carte saine puis carte estropiée) ;
- `Teams Preconstruites_01` … `_17` : une image par ligne de l'onglet « teams préconstruites ».

**Ajouter ou remplacer des images** : téléverse les PNG dans `output_img/` sur la branche `main` (Add file › Upload files, 100 fichiers maximum par envoi). Le workflow « Compresser les images » (`.github/workflows/compress-images.yml`) les convertit alors en WebP dans `img/` et retire les PNG de `output_img/` (ils restent dans l'historique git). Il peut aussi être lancé à la main depuis l'onglet Actions.

### Mettre à jour les données

Les données viennent du Google Sheet « 40k intervention » (source de vérité). Pour les régénérer :

1. Dans Google Sheets : Fichier › Télécharger › Microsoft Excel (.xlsx).
2. `pip install openpyxl` puis `python3 tools/build_data.py chemin/vers/40k_intervention.xlsx`
3. Commiter `data/data.js`.

Si l'ordre ou le nombre de lignes d'agents change, il faut régénérer aussi les images de `output_img/` pour garder la correspondance.

### Publier sur GitHub Pages

Settings › Pages › Source : *Deploy from a branch*, branche `main`, dossier `/ (root)`. Le dépôt s'appelant `40k-intervention.github.io`, le site est servi à https://40k-intervention.github.io/.
