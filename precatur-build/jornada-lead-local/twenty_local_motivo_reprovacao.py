"""Motivo da reprovação na Análise jurídica (09/12/2026). Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Para reprovar uma análise a advogada informa o MOTIVO (lista) e, se quiser, o DETALHE (texto). A regra de
etapa "Análise Jurídica → Reprovado" passa a exigir o motivo. O sistema leva o negócio para Perdido já com
o Motivo da perda "Análise jurídica recusada" e, no Detalhe da perda, quem reprovou + motivo + detalhe
(PrecaturJuridicoService.syncDecisionToDeal). As opções são as mesmas de
PRECATUR_JURIDICO_REJECTION_REASON_LABELS (precatur-juridico.constants.ts): mude nos dois lugares.
O Twenty recusa rótulo de opção com VÍRGULA ("Label must not contain a comma").

Os campos ficam na seção "Reprovação" do card da análise (twenty_local_secoes.py, rodar depois deste).
Uso:  python -I twenty_local_motivo_reprovacao.py plano|aplicar|desfazer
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

OBJETO = "analiseJuridica"
CAMPOS = [
    {
        "name": "motivoReprovacao", "type": "SELECT", "label": "Motivo da reprovação", "icon": "IconThumbDown",
        "description": "Obrigatório para reprovar. Vai para o Motivo da perda do negócio.",
        "opcoes": [
            ("BLOQUEIO_PENHORA", "Bloqueio / penhora do crédito", "red"),
            ("CESSAO_ANTERIOR", "Crédito já cedido a terceiro", "orange"),
            ("JA_PAGO", "Crédito já pago", "turquoise"),
            ("TITULARIDADE", "Crédito não é do cliente (titularidade)", "purple"),
            ("SEM_PRECATORIO", "Sem precatório expedido", "sky"),
            ("VALOR_BAIXO", "Valor líquido baixo", "yellow"),
            ("DOCUMENTACAO_INSUFICIENTE", "Documentação insuficiente nos autos", "blue"),
            ("RISCO_PROCESSUAL", "Risco processual (recurso / rescisória / nulidade)", "pink"),
            ("OUTRO", "Outro (explicar no detalhe)", "gray"),
        ],
    },
    {
        "name": "detalheReprovacao", "type": "TEXT", "label": "Detalhe da reprovação", "icon": "IconNotes",
        "description": "Explicação da reprovação (vai para o Detalhe da perda do negócio, com o nome de quem reprovou).",
    },
]
REGRA = {"name": "Análise Jurídica → Reprovado (motivo)", "objectNameSingular": OBJETO, "stageFieldName": "status",
         "stageValue": "REPROVADO", "requiredFieldNames": ["motivoReprovacao"]}


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        sys.exit(f"erro HTTP {metodo} {caminho}: " + e.read().decode()[:500])


def estado():
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:300}) { edges { node { id name } } } } } } }')
    obj = next(e["node"] for e in r["data"]["objects"]["edges"] if e["node"]["nameSingular"] == OBJETO)
    existentes = {f["node"]["name"]: f["node"]["id"] for f in obj["fields"]["edges"]}
    regras = http("GET", "/rest/regrasEtapa?limit=200")["data"]["regrasEtapa"]
    regra = next((x for x in regras if x["objectNameSingular"] == OBJETO and x["stageValue"] == REGRA["stageValue"]), None)
    return obj["id"], existentes, regra


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    objeto_id, existentes, regra = estado()
    for c in CAMPOS:
        print(f"{c['name']}: {'já existe' if c['name'] in existentes else 'a criar'}")
    if regra:
        tem = "motivoReprovacao" in (regra["requiredFieldNames"] or [])
        print(f"regra do Reprovado: existe ({regra['requiredFieldNames']}) — {'já exige o motivo' if tem else 'vai passar a exigir o motivo'}")
    else:
        print("regra do Reprovado: a criar (exige motivoReprovacao)")
    if modo == "plano":
        return
    if modo == "aplicar":
        for c in CAMPOS:
            if c["name"] in existentes:
                continue
            campo = {"objectMetadataId": objeto_id, "type": c["type"], "name": c["name"], "label": c["label"],
                     "description": c["description"], "icon": c["icon"]}
            if c["type"] == "SELECT":
                campo["options"] = [{"value": v, "label": l, "color": cor, "position": i} for i, (v, l, cor) in enumerate(c["opcoes"])]
            r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": campo}})
            print(c["name"], json.dumps(r, ensure_ascii=False)[:300])
        # a regra só é criada/alterada com o campo JÁ CRIADO: exigir um campo que não existe trava o Reprovado
        # para todo mundo (aconteceu no PRD em 09/12, quando a opção com vírgula foi recusada)
        _, existentes, _ = estado()
        if "motivoReprovacao" not in existentes:
            sys.exit("motivoReprovacao não foi criado (veja o erro acima): a regra do Reprovado NÃO foi mexida")
        if not regra:
            print("regra:", json.dumps(http("POST", "/rest/regrasEtapa", REGRA), ensure_ascii=False)[:200])
        elif "motivoReprovacao" not in (regra["requiredFieldNames"] or []):
            novos = list(regra["requiredFieldNames"] or []) + ["motivoReprovacao"]
            http("PATCH", f"/rest/regrasEtapa/{regra['id']}", {"requiredFieldNames": novos})
            print("regra: passou a exigir", novos)
    if modo == "desfazer":
        # primeiro a regra (senão o Reprovado ficaria exigindo um campo apagado)
        if regra and regra.get("name") == REGRA["name"]:
            http("DELETE", f"/rest/regrasEtapa/{regra['id']}")
            print("regra apagada")
        elif regra:
            sobra = [x for x in regra["requiredFieldNames"] if x != "motivoReprovacao"]
            http("PATCH", f"/rest/regrasEtapa/{regra['id']}", {"requiredFieldNames": sobra})
            print("regra: tirado o motivo ->", sobra)
        for c in CAMPOS:
            campo_id = existentes.get(c["name"])
            if campo_id:
                gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": campo_id, "update": {"isActive": False}}})
                r = gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": campo_id}})
                print(c["name"], json.dumps(r, ensure_ascii=False)[:300])


if __name__ == "__main__":
    main()
