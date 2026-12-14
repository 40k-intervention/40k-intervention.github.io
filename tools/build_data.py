#!/usr/bin/env python3
"""Génère data/data.js à partir de l'export xlsx du Google Sheet « 40k intervention ».

Usage : python3 tools/build_data.py chemin/vers/40k_intervention.xlsx

Correspondance des images (dossier output_img/) :
- Agents_NNN.png : les lignes de l'onglet « Agent (sans token) » dont la quantité est > 0,
  dans l'ordre du tableur (une ligne = une image ; carte saine puis carte estropiée).
- Teams Preconstruites_NN.png : les lignes de l'onglet « teams préconstruites », dans l'ordre.
"""
import json
import re
import sys
import unicodedata
from datetime import date

import openpyxl


# Équilibrage validé par l'auteur mais pas encore coché dans le Google Sheet (colonne « équilibrage validé ? »).
# À vider une fois la case cochée dans le Sheet : la valeur du Sheet fait foi.
VALIDES_EN_ATTENTE = {
    "Khar-IX, Alpha Skitarii", "Gall-315, Skitarii Mitrailleur", "Nyl-0, Skitarii Ranger",
    "0z0, Vérificateur", "P17E, Skitarii Mitrailleur", "Vir314n, Maréchal Skitari",
}  # Rangers Skitarii, validé le 12/12/2026


def clean(v):
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def strip_tags(s):
    return re.sub(r"<[^>]+>", "", s or "").strip()


def norm(s):
    s = strip_tags(s).lower()
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("’", "'")
    return re.sub(r"\s+", " ", s).strip()


def main(path):
    wb = openpyxl.load_workbook(path, data_only=True)

    # ---------------------------------------------------------------- agents
    ws = wb["Agent (sans token)"]
    hdr = [c.value for c in ws[1]]
    col = {h: i for i, h in enumerate(hdr) if h}
    agents, by_num, img = [], {}, 0
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not r[col["nom"]] or not r[col["qté"]]:
            continue
        img += 1
        num = int(r[col["num"]])
        wounded = bool(r[col["blessé"]])

        def capa(n, caps):
            nom = r[col["capa %d nom" % n if n < 3 else "Capa 3 nom"]]
            if not nom:
                return None
            return {
                "nom": clean(nom),
                "texte": clean(r[col["capa %d" % n if n < 3 else "Capa 3"]]) or "",
                "dmg": clean(r[col["capa %d dmg" % n]]),
                "icone": clean(r[col["capa %d icône" % n if n < 3 else "Capa 3 icône"]]),
            }

        prof = {
            "pv": clean(r[col["pv"]]), "nc": clean(r[col["Nb C"]]), "vc": clean(r[col["VC"]]),
            "nt": clean(r[col["nb T"]]), "vt": clean(r[col["VT"]]), "vd": clean(r[col["VD"]]),
            "mv": clean(r[col["Mv"]]),
            "capas": [c for c in (capa(1, 0), capa(2, 0), capa(3, 0)) if c],
            "img": "Agents_%03d.png" % img,
        }
        if num not in by_num:
            kw = [k.strip() for k in (r[col["mots-clés"]] or "").split(" - ") if k.strip()]
            a = {
                "id": num,
                "nom": strip_tags(r[col["nom"]]),
                "faction": clean(r[col["faction"]]),
                "pts": clean(r[col["pts"]]),
                "mots": kw,
                "socle": clean(r[col["base size"]]),
                "valide": bool(r[col["équilibrage validé ?"]]),
                "illustrateur": clean(r[col["illustrateur"]]),
                "sain": None, "estropie": None,
            }
            by_num[num] = a
            agents.append(a)
        a = by_num[num]
        a["estropie" if wounded else "sain"] = prof
    for a in agents:
        a["sain"] = a["sain"] or a["estropie"]
        a["estropie"] = a["estropie"] or a["sain"]
        if a["nom"] in VALIDES_EN_ATTENTE:
            a["valide"] = True
        a["leader"] = next((c["nom"] for c in a["sain"]["capas"] if (c["icone"] == "leader" or str(c["nom"]).lower().startswith("leader"))), None)
        a["mercenaire"] = any(norm(c["nom"]).startswith("mercenaire") for c in a["sain"]["capas"])

    # ---------------------------------------------------------------- ordres
    ws = wb["Ordres"]
    ordres = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not r[2]:
            continue
        ordres.append({
            "id": len(ordres) + 1,
            "tactique": clean(r[2]), "descTac": clean(r[4]) or "", "timingTac": clean(r[5]),
            "commandement": clean(r[7]), "descCom": clean(r[9]) or "", "timingCom": clean(r[10]),
            # type imprimé sur chaque moitié (« COMMANDEMENT : LAMES DE KHAINE », « BÉNÉDICTION DE MARTYR »…)
            "typeTac": clean(r[1]), "typeCom": clean(r[6]),
        })
    okey = {norm(o["tactique"]) + " // " + norm(o["commandement"]): o["id"] for o in ordres}

    # ---------------------------------------------------------------- teams
    ws = wb["teams préconstruites"]
    name_to_id = {norm(a["nom"]): a["id"] for a in agents}
    teams, warnings = [], []
    # colonnes repérées par leur en-tête : agents = de « agent 1 » jusqu'avant « ordre 1 » (colonnes sans titre comprises),
    # ordres = colonnes « ordre N ». Résiste à l'ajout de colonnes d'agents.
    head = [str(h or "").strip().lower() for h in next(ws.iter_rows(max_row=1, values_only=True))]
    o_cols = [k for k, h in enumerate(head) if re.match(r"^ordre\s*\d+$", h)]
    a_first = next(k for k, h in enumerate(head) if re.match(r"^agent\s*\d+$", h))
    a_cols = list(range(a_first, o_cols[0]))
    for i, r in enumerate(ws.iter_rows(min_row=2, values_only=True)):
        if not r[0]:
            continue
        t = {"nom": clean(r[0]), "desc": clean(r[1]), "img": "Teams Preconstruites_%02d.png" % (len(teams) + 1),
             "agents": [], "alternatifs": [], "ordres": [], "ordresAlt": [], "libres": []}
        for v in (r[k] for k in a_cols if k < len(r)):
            if not v:
                continue
            alt = "alternatif" in v.lower()
            n = strip_tags(re.sub(r"<fs=\d+>[^<]*alternatif[^<]*</fs>", "", v, flags=re.I))   # retire « (Agent alternatif) », garde un nom simplement mis en forme
            if not n.strip():
                continue
            mult = 1
            m = re.match(r"^(.*?)\s*x(\d)$", n)
            if m:
                n, mult = m.group(1), int(m.group(2))
            aid = name_to_id.get(norm(n))
            if aid is None:
                t["libres"].append(n)
                warnings.append("team %s : agent inconnu %r" % (t["nom"], n))
                continue
            for _ in range(mult):
                (t["alternatifs"] if alt else t["agents"]).append(aid)
        for v in (r[k] for k in o_cols if k < len(r)):
            if not v:
                continue
            alt = "alternatif" in v.lower()   # « (ordre alternatif) » : chargé avec les agents alternatifs
            v = re.sub(r"<fs=\d+>[^<]*alternatif[^<]*</fs>", "", v, flags=re.I)
            k = norm(v).replace(" //", " //").strip()
            k = re.sub(r"\s*//\s*", " // ", k)
            oid = okey.get(k)
            if oid is None:
                warnings.append("team %s : ordre inconnu %r" % (t["nom"], v))
                t["libres"].append(strip_tags(v))
            else:
                (t["ordresAlt"] if alt else t["ordres"]).append(oid)
        teams.append(t)

    out = {"genere": date.today().isoformat(), "agents": agents, "ordres": ordres, "teams": teams}
    with open("data/data.js", "w", encoding="utf-8") as f:
        f.write("// Généré par tools/build_data.py depuis le Google Sheet « 40k intervention ». Ne pas éditer à la main.\n")
        f.write("window.DATA = ")
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(len(agents), "agents,", len(ordres), "ordres,", len(teams), "teams,", img, "images d'agents")
    for w in warnings:
        print("ATTENTION", w)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "40k_intervention.xlsx")
