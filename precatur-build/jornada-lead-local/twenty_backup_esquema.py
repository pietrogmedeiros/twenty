"""Backup somente-leitura do esquema do Twenty (objetos, campos, visões).

Uso:  python -I twenty_backup_esquema.py [--ambiente local|hml|prd|...]
Lê TWENTY_URL e TWENTY_API_KEY de .twenty.<ambiente>.env (ignorado pelo git; ver _ambiente.py).
Grava em backups_twenty/<ambiente>/esquema_AAAAMMDD_HHMMSS.json (no local, em backups_twenty/).
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

CFG, _URL, AMBIENTE, PASTA_BACKUP = carregar()


def gql(path, query):
    req = urllib.request.Request(
        CFG["TWENTY_URL"].rstrip("/") + path,
        data=json.dumps({"query": query}).encode(),
        headers={
            "Authorization": "Bearer " + CFG["TWENTY_API_KEY"],
            "Content-Type": "application/json",
            "User-Agent": "precatur-cliente/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return {"errors": [{"message": f"HTTP {e.code}: {e.read().decode()[:300]}"}]}


def main():
    q = """{ objects(paging:{first:200}) { edges { node {
      id nameSingular namePlural labelSingular labelPlural isSystem isActive icon
      fields(paging:{first:500}) { edges { node {
        id name label type isActive isSystem isNullable description icon
        defaultValue options
      } } }
    } } } }"""
    r = gql("/metadata", q)
    if "errors" in r:
        print("ERRO objetos/campos:", json.dumps(r["errors"], ensure_ascii=False)[:800])
        sys.exit(1)
    objetos = []
    for e in r["data"]["objects"]["edges"]:
        o = e["node"]
        o["fields"] = [f["node"] for f in o["fields"]["edges"]]
        objetos.append(o)

    # Visões (ordem/visibilidade dos campos). O nome do campo varia entre versões; tentamos 2 formas.
    visoes, aviso = None, None
    for q2 in (
        "{ getViews { id name type objectMetadataId position viewFields { id fieldMetadataId position isVisible size } } }",
        "{ getCoreViews { id name type objectMetadataId position viewFields { id fieldMetadataId position isVisible size } } }",
    ):
        rv = gql("/metadata", q2)
        if "errors" not in rv:
            visoes = list(rv["data"].values())[0]
            break
        aviso = json.dumps(rv["errors"], ensure_ascii=False)[:500]
    if visoes is None:
        print("AVISO: visões não lidas:", aviso)

    arq = os.path.join(PASTA_BACKUP, f"esquema_{datetime.now():%Y%m%d_%H%M%S}.json")
    with open(arq, "w", encoding="utf-8") as f:
        json.dump({"objetos": objetos, "visoes": visoes}, f, ensure_ascii=False, indent=1)
    print("Salvo:", arq)
    for o in objetos:
        if o["isActive"] and not o["isSystem"]:
            ativos = [f for f in o["fields"] if f["isActive"] and not f["isSystem"]]
            print(f'{o["labelSingular"]:28s} {len(ativos):3d} campos')
    print("Visões:", "não lidas" if visoes is None else len(visoes))


if __name__ == "__main__":
    main()
