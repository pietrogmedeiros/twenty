"""Campos "Estado civil" e "Regime de bens" (seleção) na Negociação. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Ficam na seção Documentos do card (junto da Certidão civil). Mesmo padrão do campo "Crédito em análise".
Uso:  python -I twenty_local_estado_civil.py plano|aplicar|desfazer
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

CAMPOS = [
    {
        "name": "estadoCivil", "label": "Estado civil", "icon": "IconHeart",
        "description": "Estado civil do cedente (confere com a certidão civil).",
        "opcoes": [
            ("SOLTEIRO", "Solteiro(a)", "blue"), ("CASADO", "Casado(a)", "green"),
            ("UNIAO_ESTAVEL", "União estável", "turquoise"), ("SEPARADO", "Separado(a)", "orange"),
            ("DIVORCIADO", "Divorciado(a)", "purple"), ("VIUVO", "Viúvo(a)", "gray"),
        ],
    },
    {
        "name": "regimeDeBens", "label": "Regime de bens", "icon": "IconScale",
        "description": "Regime de bens do casamento ou da união estável do cedente.",
        "opcoes": [
            ("COMUNHAO_PARCIAL", "Comunhão parcial", "blue"), ("COMUNHAO_UNIVERSAL", "Comunhão universal", "purple"),
            ("SEPARACAO_TOTAL", "Separação total", "green"), ("SEPARACAO_OBRIGATORIA", "Separação obrigatória", "orange"),
            ("PARTICIPACAO_FINAL_AQUESTOS", "Participação final nos aquestos", "turquoise"),
            ("NAO_SE_APLICA", "Não se aplica", "gray"),
        ],
    },
]


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def estado():
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:300}) { edges { node { id name } } } } } } }')
    neg = next(e["node"] for e in r["data"]["objects"]["edges"] if e["node"]["nameSingular"] == "negociacao")
    existentes = {f["node"]["name"]: f["node"]["id"] for f in neg["fields"]["edges"]}
    return neg["id"], existentes


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    negociacao_id, existentes = estado()
    for c in CAMPOS:
        print(f"{c['name']}: {'já existe' if c['name'] in existentes else 'a criar'} ({len(c['opcoes'])} opções)")
    if modo == "plano":
        return
    for c in CAMPOS:
        campo_id = existentes.get(c["name"])
        if modo == "aplicar" and not campo_id:
            options = [{"value": v, "label": l, "color": cor, "position": i} for i, (v, l, cor) in enumerate(c["opcoes"])]
            r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": {
                "objectMetadataId": negociacao_id, "type": "SELECT", "name": c["name"], "label": c["label"],
                "description": c["description"], "icon": c["icon"], "options": options,
            }}})
            print(c["name"], json.dumps(r, ensure_ascii=False)[:300])
        if modo == "desfazer" and campo_id:
            gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": campo_id, "update": {"isActive": False}}})
            r = gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": campo_id}})
            print(c["name"], json.dumps(r, ensure_ascii=False)[:300])


if __name__ == "__main__":
    main()
