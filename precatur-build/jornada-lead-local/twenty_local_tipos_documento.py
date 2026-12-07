"""Tipos de documento novos no anexo (attachment.tipoDocumento), para a aba Arquivos por etapa.

Novos: Cálculo homologado, Cálculo atualizado e uma certidão por tipo (as mesmas 7 da seção
"Certidões" da Análise jurídica). Os genéricos "Cálculo" e "Certidão (fiscal/judicial)" continuam
(anexos antigos seguem com eles e aparecem em "Outros" na aba Arquivos).
As opções existentes são mantidas com o mesmo id; as novas entram logo depois do genérico.
Ambiente: --ambiente local|hml|prd|hml-salvador|prd-salvador (ver _ambiente.py).
Uso:  python -I twenty_local_tipos_documento.py plano|aplicar|desfazer
Fora do local, gravar exige --sim. "desfazer" só tira as opções novas que nenhum anexo usa.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

CAMPO = "tipoDocumento"
# (depois de qual opção existente, [(valor, rótulo, cor)])
NOVAS = [
    ("CALCULO", [
        ("CALCULO_HOMOLOGADO", "Cálculo homologado", "blue"),
        ("CALCULO_ATUALIZADO", "Cálculo atualizado", "blue"),
    ]),
    ("CERTIDAO", [
        ("CERTIDAO_UNIAO", "Certidão: União", "orange"),
        ("CERTIDAO_ESTADUAL", "Certidão: Estaduais", "orange"),
        ("CERTIDAO_MUNICIPAL", "Certidão: Municipais", "orange"),
        ("CERTIDAO_TRABALHISTA", "Certidão: Trabalhistas", "orange"),
        ("CERTIDAO_JUSTICA_FEDERAL", "Certidão: Justiça Federal", "orange"),
        ("CERTIDAO_JUSTICA_ESTADUAL_1G", "Certidão: Just. Estadual 1º grau", "orange"),
        ("CERTIDAO_JUSTICA_ESTADUAL_2G", "Certidão: Just. Estadual 2º grau", "orange"),
    ]),
]
VALORES_NOVOS = {v for _, lista in NOVAS for v, _, _ in lista}


def gql(caminho, q, v=None):
    rq = urllib.request.Request(URL + caminho, data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def campo_atual():
    r = gql("/metadata", '{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:300}) '
                         '{ edges { node { id name options } } } } } } }')
    if "errors" in r:
        sys.exit("erro ao ler metadados: " + json.dumps(r["errors"], ensure_ascii=False)[:400])
    anexo = next(e["node"] for e in r["data"]["objects"]["edges"] if e["node"]["nameSingular"] == "attachment")
    campo = next((f["node"] for f in anexo["fields"]["edges"] if f["node"]["name"] == CAMPO), None)
    if campo is None:
        sys.exit(f"campo attachment.{CAMPO} não existe neste ambiente")
    return campo["id"], sorted(campo["options"] or [], key=lambda o: o["position"])


def em_uso(valores):
    """Quantos anexos usam cada valor (para não apagar opção com dado)."""
    uso = {}
    for v in valores:
        r = gql("/graphql", 'query($f: AttachmentFilterInput){ attachments(filter:$f) { totalCount } }',
                {"f": {CAMPO: {"eq": v}}})
        uso[v] = (r.get("data") or {}).get("attachments", {}).get("totalCount")
    return uso


def gravar(campo_id, opcoes):
    for i, o in enumerate(opcoes):
        o["position"] = i
    r = gql("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id options } }",
            {"i": {"id": campo_id, "update": {"options": opcoes}}})
    if "errors" in r:
        sys.exit("erro ao gravar: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
    return r["data"]["updateOneField"]["options"]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    campo_id, opcoes = campo_atual()
    existentes = {o["value"] for o in opcoes}
    faltam = [v for v in VALORES_NOVOS if v not in existentes]
    print(f"attachment.{CAMPO}: {len(opcoes)} opções; novas a criar: {len(faltam)} de {len(VALORES_NOVOS)}")
    for depois, lista in NOVAS:
        for v, l, _ in lista:
            print(f"  {'já existe' if v in existentes else 'a criar  '}  {v} = {l}  (depois de {depois})")
    if modo == "plano":
        return

    carimbo = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup = os.path.join(PASTA_BACKUP, f"tipos_documento_antes_{carimbo}.json")
    json.dump({"campoId": campo_id, "options": opcoes}, open(backup, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("backup:", backup)

    if modo == "aplicar":
        if not faltam:
            print("nada a fazer")
            return
        novas_opcoes = []
        for o in opcoes:
            novas_opcoes.append({k: o[k] for k in ("id", "value", "label", "color", "position")})
            for depois, lista in NOVAS:
                if o["value"] == depois:
                    novas_opcoes += [{"value": v, "label": l, "color": c, "position": 0}
                                     for v, l, c in lista if v not in existentes]
        # Genérico ausente neste ambiente: as novas vão para o fim
        colocadas = {o["value"] for o in novas_opcoes}
        novas_opcoes += [{"value": v, "label": l, "color": c, "position": 0}
                         for _, lista in NOVAS for v, l, c in lista if v not in colocadas]
        final = gravar(campo_id, novas_opcoes)
        print("gravado:", len(final), "opções")
    elif modo == "desfazer":
        uso = em_uso([v for v in VALORES_NOVOS if v in existentes])
        presas = {v: n for v, n in uso.items() if n != 0}
        if presas:
            print("mantidas (há anexos com elas ou a contagem falhou):", presas)
        restantes = [{k: o[k] for k in ("id", "value", "label", "color", "position")}
                     for o in opcoes if o["value"] not in VALORES_NOVOS or o["value"] in presas]
        final = gravar(campo_id, restantes)
        print("gravado:", len(final), "opções")
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
