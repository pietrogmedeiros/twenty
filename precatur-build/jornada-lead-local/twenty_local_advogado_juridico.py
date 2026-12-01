"""Campo "Advogado jurídico" na Negociação (espelho do Advogado responsável da Análise) — SOMENTE NO TWENTY LOCAL.

O campo é preenchido pelo sistema (listener) quando o advogado da análise muda; na tela fica só leitura.
Uso:  python -I twenty_local_advogado_juridico.py plano|aplicar|desfazer
Recusa qualquer URL que não seja localhost.
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: este script só roda contra o Twenty local (localhost).")
NOME = "advogadoJuridico"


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
    campo = next((f["node"]["id"] for f in objetos["negociacao"]["fields"]["edges"] if f["node"]["name"] == NOME), None)
    return objetos["negociacao"]["id"], objetos["workspaceMember"]["id"], campo


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    negociacao_id, membro_id, campo_id = ids()
    print(f"negociacao={negociacao_id} workspaceMember={membro_id} campo existente={campo_id}")
    if modo == "plano":
        return
    if modo == "aplicar":
        if campo_id:
            print("já existe, nada a fazer")
            return
        r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": {
            "objectMetadataId": negociacao_id, "type": "RELATION", "name": NOME, "label": "Advogado jurídico",
            "description": "Preenchido pelo sistema a partir do Advogado responsável da Análise Jurídica.",
            "icon": "IconScale", "isUIReadOnly": True,
            "relationCreationPayload": {"targetObjectMetadataId": membro_id, "type": "MANY_TO_ONE",
                                        "targetFieldLabel": "Negociações com advogado", "targetFieldIcon": "IconScale"},
        }}})
        print(json.dumps(r, ensure_ascii=False)[:600])
    if modo == "desfazer" and campo_id:
        gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": campo_id, "update": {"isActive": False}}})
        r = gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": campo_id}})
        print(json.dumps(r, ensure_ascii=False)[:400])


if __name__ == "__main__":
    main()
