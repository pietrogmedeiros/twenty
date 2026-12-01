"""Renomeia a aba "Timeline" para "Histórico" nas páginas de registro. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Uso:  python -I twenty_local_aba_historico.py plano|aplicar|desfazer
O desfazer volta para "Timeline". Fora do local, gravar exige --sim (ver _ambiente.py).
"""
import json
import os
import sys
import urllib.error
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()


def gql(q, v=None):
    b = {"query": q}
    if v:
        b["variables"] = v
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps(b).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:500]]}


modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
de, para = ("Histórico", "Timeline") if modo == "desfazer" else ("Timeline", "Histórico")

t = gql('{ __type(name:"UpdatePageLayoutTabInput") { inputFields { name type { kind name ofType { name } } } } }')
print("UpdatePageLayoutTabInput:", [(f["name"], f["type"].get("name") or f["type"]["ofType"]["name"]) for f in t["data"]["__type"]["inputFields"]])

objs = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular isActive isSystem } } } }')["data"]["objects"]["edges"]
alvos = []
for e in objs:
    o = e["node"]
    if not o["isActive"] or o["isSystem"]:
        continue  # só objetos de uso normal (fora mensagens, calendário, bloqueios etc.)
    r = gql('query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE) { id tabs { id title widgets { type } } } }', {"o": o["id"]})
    for lay in (r.get("data") or {}).get("getPageLayouts") or []:
        for tab in lay["tabs"]:
            if tab["title"] == de and any(w["type"] == "TIMELINE" for w in tab["widgets"]):
                alvos.append((o["nameSingular"], tab["id"]))
print(f"abas '{de}' com widget de timeline:", len(alvos), [a[0] for a in alvos])
if modo == "plano":
    sys.exit(0)
for nome, tid in alvos:
    r = gql("mutation($id: String!, $i: UpdatePageLayoutTabInput!){ updatePageLayoutTab(id:$id, input:$i){ id title } }", {"id": tid, "i": {"title": para}})
    print(nome, "ERRO " + str(r["errors"])[:300] if "errors" in r else f"-> {para}")
