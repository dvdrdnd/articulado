"""Vigía del BOE para Articulado: cada semana compara la fecha de última modificación de cada artículo
(API de datos abiertos de legislación consolidada) con la fecha en que se escribieron sus preguntas.
Si una ley ha cambiado, lista los artículos y las preguntas afectadas, escribe vigia.json y abre un issue.
Solo biblioteca estándar. Uso: python3 vigia_boe.py [ruta/banco.json]"""
import json, sys, os, re, urllib.request, xml.etree.ElementTree as ET, datetime

API = "https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/{}/texto/indice"


def indice(boe_id):
    req = urllib.request.Request(API.format(boe_id), headers={"Accept": "application/xml", "User-Agent": "articulado-vigia/1.0"})
    raw = urllib.request.urlopen(req, timeout=60).read()
    root = ET.fromstring(raw)
    bloques = {}
    for b in root.iter("bloque"):
        bid = (b.findtext("id") or "").strip()
        f = (b.findtext("fecha_actualizacion") or "").strip()
        if bid and re.fullmatch(r"\d{8}", f):
            bloques[bid] = dict(titulo=(b.findtext("titulo") or "").strip(), fecha=f"{f[:4]}-{f[4:6]}-{f[6:]}")
    return bloques


def main(ruta):
    banco = json.load(open(ruta))
    hoy = datetime.date.today().isoformat()
    informe = {"comprobado": hoy, "leyes": {}, "cambios": []}
    for clave, ley in banco["leyes"].items():
        if not str(ley.get("id", "")).startswith("BOE-"):
            continue
        try:
            bl = indice(ley["id"])
        except Exception as e:
            informe["leyes"][clave] = {"error": str(e)}
            continue
        leido = ley.get("leido", "1900-01-01")
        cambiados = {k: v for k, v in bl.items() if v["fecha"] > leido}
        ultima = max((v["fecha"] for v in bl.values()), default=None)
        informe["leyes"][clave] = {"nombre": ley["nombre"], "leido": leido, "ultima_modificacion": ultima, "bloques": len(bl)}
        for p in banco["preguntas"]:
            if p.get("ley") != clave or not p["fuente"].get("articulo"):
                continue
            num = str(p["fuente"]["articulo"]).split(".")[0].strip()
            b = cambiados.get(f"a{num}")
            if b:
                informe["cambios"].append({"ley": clave, "articulo": num, "fecha": b["fecha"], "pregunta": p["id"], "enunciado": p["enunciado"]})
    json.dump(informe, open("vigia.json", "w"), ensure_ascii=False, indent=1)
    resumen = [f"Comprobado el {hoy}."]
    for k, v in informe["leyes"].items():
        resumen.append(f"- {k}: " + (f"ERROR {v['error']}" if "error" in v else f"{v['bloques']} bloques, última modificación {v['ultima_modificacion']}, preguntas escritas el {v['leido']}"))
    if informe["cambios"]:
        resumen.append(f"\n{len(informe['cambios'])} preguntas afectadas por cambios posteriores:")
        resumen += [f"- {c['ley']} art. {c['articulo']} ({c['fecha']}): {c['pregunta']} — {c['enunciado']}" for c in informe["cambios"]]
    texto = "\n".join(resumen)
    print(texto)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        open(os.environ["GITHUB_STEP_SUMMARY"], "a").write(texto + "\n")
    errores = any("error" in v for v in informe["leyes"].values())
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as fh:
        fh.write(f"cambios={len(informe['cambios'])}\nerrores={int(errores)}\n")
    open("vigia-resumen.md", "w").write(texto + "\n")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "app/banco.json")
