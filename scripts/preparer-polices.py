#!/usr/bin/env python3
"""Prépare les polices embarquées du générateur de QR 3D.

La page /qr-3d/ porte une CSP `connect-src 'none'` : elle n'a pas le droit
d'émettre la moindre requête réseau. Une police ne peut donc pas être
téléchargée au moment où on en a besoin — elle doit être DANS le code.

Ce script part des WOFF livrés par les paquets @fontsource, réduit chaque
police aux caractères latins utiles, la convertit en TTF et l'encode en
base64 dans un module JavaScript. Le résultat est committé : le build n'a
besoin ni de Python ni de fontTools.

    python3 scripts/preparer-polices.py

Toutes les polices retenues sont sous licence SIL Open Font License ou
Apache 2.0 : leur incorporation dans un logiciel est permise, et les objets
imprimés avec ne sont pas des œuvres dérivées de la police. Rien n'empêche
donc de vendre ce qui sort de l'outil.
"""

import base64
import io
import json
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "src", "qr3d", "text", "fonts")

# Caractères conservés : ASCII imprimable, latin-1 (accents français
# compris), ligatures œ, euro, apostrophe typographique et tirets.
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x100))
    + [0x152, 0x153, 0x20AC, 0x2019, 0x2013, 0x2014]
)

# Le choix est guidé par l'impression, pas par le goût : à buse 0,4 mm, un
# fût de lettre fin ne sort pas. Les graisses élevées sont donc la règle,
# et aucune police à empattements fins n'est proposée.
POLICES = [
    {
        "id": "inter-bold",
        "label": "Inter Gras",
        "note": "Sans serif neutre. Le choix par défaut.",
        "paquet": "@fontsource/inter",
        "fichier": "inter-latin-700-normal.woff",
        "licence": "SIL Open Font License 1.1",
    },
    {
        "id": "inter-regular",
        "label": "Inter",
        "note": "Plus léger : à réserver aux grandes tailles.",
        "paquet": "@fontsource/inter",
        "fichier": "inter-latin-400-normal.woff",
        "licence": "SIL Open Font License 1.1",
    },
    {
        "id": "archivo-black",
        "label": "Archivo Black",
        "note": "Très gras. Le plus sûr à imprimer, même petit.",
        "paquet": "@fontsource/archivo-black",
        "fichier": "archivo-black-latin-400-normal.woff",
        "licence": "SIL Open Font License 1.1",
    },
    {
        "id": "roboto-condensed-bold",
        "label": "Roboto Condensed Gras",
        "note": "Étroit : pour un texte long sur une plaque étroite.",
        "paquet": "@fontsource/roboto-condensed",
        "fichier": "roboto-condensed-latin-700-normal.woff",
        "licence": "Apache License 2.0",
    },
]


def sous_ensemble(chemin_woff):
    """WOFF → TTF réduit aux caractères utiles, en mémoire."""
    police = TTFont(chemin_woff)
    police.flavor = None  # retire la compression WOFF : on veut du TTF nu

    options = subset.Options()
    options.layout_features = []  # ni ligatures ni crénage contextuel
    options.name_IDs = ["*"]  # on garde les noms, dont la licence
    options.notdef_outline = True
    options.drop_tables += ["DSIG"]

    reducteur = subset.Subsetter(options=options)
    reducteur.populate(unicodes=UNICODES)
    reducteur.subset(police)

    tampon = io.BytesIO()
    police.save(tampon)
    return tampon.getvalue()


def main():
    os.makedirs(SORTIE, exist_ok=True)
    index = []
    total = 0
    manquantes = []

    for spec in POLICES:
        source = os.path.join(
            RACINE, "node_modules", spec["paquet"], "files", spec["fichier"]
        )
        if not os.path.exists(source):
            manquantes.append(f'{spec["id"]} → {spec["paquet"]}')
            continue

        donnees = sous_ensemble(source)
        b64 = base64.b64encode(donnees).decode("ascii")
        total += len(b64)

        cible = os.path.join(SORTIE, f'{spec["id"]}.js')
        with open(cible, "w", encoding="utf-8") as f:
            f.write(
                "// Fichier généré par scripts/preparer-polices.py — ne pas éditer.\n"
                f'// {spec["label"]} — {spec["licence"]}\n'
                f'// Réduit aux caractères latins utiles : {len(donnees)} octets de TTF.\n'
                f"export default '{b64}';\n"
            )
        print(
            f'  {spec["id"]:<24} {len(donnees):>7} o de TTF '
            f"→ {len(b64):>7} o de base64"
        )
        index.append(
            {
                "id": spec["id"],
                "label": spec["label"],
                "note": spec["note"],
                "licence": spec["licence"],
            }
        )

    if manquantes:
        print("\nPaquets absents, polices ignorées :")
        for m in manquantes:
            print("  -", m)
        print("  npm install -D " + " ".join(sorted({m.split("→ ")[1] for m in manquantes})))

    # L'index est généré avec les polices : impossible que la liste
    # proposée dans l'interface diverge des fichiers réellement présents.
    with open(os.path.join(SORTIE, "index.js"), "w", encoding="utf-8") as f:
        f.write("// Fichier généré par scripts/preparer-polices.py — ne pas éditer.\n")
        f.write("//\n")
        f.write("// Chaque police est en import dynamique : son poids n'est chargé\n")
        f.write("// que lorsqu'on ajoute réellement du texte au modèle.\n\n")
        f.write("export const FONTS = ")
        f.write(json.dumps(index, ensure_ascii=False, indent=2))
        f.write(";\n\nexport const LOADERS = {\n")
        for entree in index:
            f.write(f"  '{entree['id']}': () => import('./{entree['id']}.js'),\n")
        f.write("};\n")

    print(f"\n{len(index)} police(s), {total / 1024:.0f} Ko de base64 au total.")
    return 0 if index else 1


if __name__ == "__main__":
    sys.exit(main())
