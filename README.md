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

Le site affiche les cartes depuis le dossier `output_img/` à la racine du dépôt :

- `output_img/Agents_001.png` … `Agents_196.png` : une image par ligne de l'onglet « Agent (sans token) » dont la quantité est supérieure à 0, dans l'ordre du tableur (carte saine puis carte estropiée) ;
- `output_img/Teams Preconstruites_01.png` … `_17.png` : une image par ligne de l'onglet « teams préconstruites ».

Sans ces images, le site fonctionne quand même : les fiches sont générées à partir des données et un message signale l'image absente.

### Mettre à jour les données

Les données viennent du Google Sheet « 40k intervention » (source de vérité). Pour les régénérer :

1. Dans Google Sheets : Fichier › Télécharger › Microsoft Excel (.xlsx).
2. `pip install openpyxl` puis `python3 tools/build_data.py chemin/vers/40k_intervention.xlsx`
3. Commiter `data/data.js`.

Si l'ordre ou le nombre de lignes d'agents change, il faut régénérer aussi les images de `output_img/` pour garder la correspondance.

### Publier sur GitHub Pages

Settings › Pages › Source : *Deploy from a branch*, branche `main`, dossier `/ (root)`. Le site est ensuite servi à `https://<organisation>.github.io/intervention-team-builder/`.
