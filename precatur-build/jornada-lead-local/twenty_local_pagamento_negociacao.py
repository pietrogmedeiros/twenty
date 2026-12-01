"""Liga o Pagamento à Negociação (campo "Negociação" no pagamento, "Pagamentos" na negociação). Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Na negociação, o "+" do campo Pagamentos cria o pagamento já ligado; o sistema (listener) completa
precatório, tipo, valor, dados bancários e status a partir da negociação.
Uso:  python -I twenty_local_pagamento_negociacao.py plano|aplicar|desfazer
Fora do local, gravar exige --sim (ver _ambiente.py).
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
NOME = "negociacao"


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def ids():
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:300}) { edges { node { id name } } } } } } }')
    objetos = {e["node"]["nameSingular"]: e["node"] for e in r["data"]["objects"]["edges"]}
    campo = next((f["node"]["id"] for f in objetos["pagamento"]["fields"]["edges"] if f["node"]["name"] == NOME), None)
    return objetos["pagamento"]["id"], objetos["negociacao"]["id"], campo


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    pagamento_id, negociacao_id, campo_id = ids()
    print(f"pagamento={pagamento_id} negociacao={negociacao_id} campo existente={campo_id}")
    if modo == "plano":
        return
    if modo == "aplicar":
        if campo_id:
            print("já existe, nada a fazer")
            return
        r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": {
            "objectMetadataId": pagamento_id, "type": "RELATION", "name": NOME, "label": "Negociação",
            "description": "Negociação paga. Criado pela negociação, o sistema completa precatório, tipo, valor e dados bancários.",
            "icon": "IconBriefcase",
            "relationCreationPayload": {"targetObjectMetadataId": negociacao_id, "type": "MANY_TO_ONE",
                                        "targetFieldLabel": "Pagamentos", "targetFieldIcon": "IconCash"},
        }}})
        print(json.dumps(r, ensure_ascii=False)[:600])
    if modo == "desfazer" and campo_id:
        gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": campo_id, "update": {"isActive": False}}})
        r = gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": campo_id}})
        print(json.dumps(r, ensure_ascii=False)[:400])


if __name__ == "__main__":
    main()
