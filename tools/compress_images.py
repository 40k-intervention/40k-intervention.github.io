#!/usr/bin/env python3
"""Compresse les cartes de output_img/ (PNG ~3,4 Mo) en WebP légers (~100 Ko), dans le même dossier.

- Agents_NNN.png              -> output_img/Agents_NNN.webp             (1200 px de large)
- Teams Preconstruites_NN.png -> output_img/Teams_Preconstruites_NN.webp (taille d'origine, max 716 px)
Les autres images de output_img/ sont ignorées.
Avec --supprimer, les PNG convertis sont ensuite supprimés (ils restent dans l'historique git).
Lancé automatiquement par .github/workflows/compress-images.yml.
"""
import os
import re
import sys

from PIL import Image

SRC = DST = 'output_img'
PATTERN = re.compile(r'^(Agents_\d{3}|Teams Preconstruites_\d{2})\.png$')


def main(delete):
    os.makedirs(DST, exist_ok=True)
    done = 0
    for f in sorted(os.listdir(SRC)) if os.path.isdir(SRC) else []:
        m = PATTERN.match(f)
        if not m:
            continue
        name = m.group(1).replace(' ', '_')
        im = Image.open(os.path.join(SRC, f)).convert('RGB')
        w = 1200 if name.startswith('Agents') else 716
        if im.width > w:
            im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(os.path.join(DST, name + '.webp'), 'WEBP', quality=80, method=4)
        done += 1
        if delete:
            os.remove(os.path.join(SRC, f))
    print(done, 'image(s) compressée(s)')


if __name__ == '__main__':
    main('--supprimer' in sys.argv)
