"""Etapa "Documentação" na Análise jurídica, depois da Análise definitiva (pedido de 07/12/2026).

O que faz (modo aplicar):
  1. analiseJuridica.status ganha DOCUMENTACAO ("Documentação"), logo depois de ANALISE_DEFINITIVA.
  2. negociacao.decisaoJuridica ganha AGUARDANDO_DOCUMENTACAO ("Aguardando documentação"), logo depois
     de AGUARDANDO_ANALISE_DEFINITIVA — é o que o card do negócio mostra enquanto a análise está na etapa.

Ordem: rodar ANTES do código que conhece a etapa (o servidor grava AGUARDANDO_DOCUMENTACAO no negócio;
sem a opção a gravação falha). Idempotente.

Uso:  python -I twenty_local_etapa_documentacao.py plano|aplicar|desfazer --ambiente prd [--sim]
O desfazer só remove as opções se nenhum registro estiver usando.
Backup das opções em backups_twenty/<amb>/etapa_documentacao_antes.json.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
KEY = cfg["TWENTY_API_KEY"]
BKP = os.path.join(PASTA_BACKUP, "etapa_documentacao_antes.json")

# (objeto, plural REST, campo, depois_de, opção nova)
MUDANCAS = [
    ("analiseJuridica", "analisesJuridicas", "status", "ANALISE_DEFINITIVA",
     {"label": "Documentação", "value": "DOCUMENTACAO", "color": "sky"}),
    ("negociacao", "negociacoes", "decisaoJuridica", "AGUARDANDO_ANALISE_DEFINITIVA",
     {"label": "Aguardando documentação", "value": "AGUARDANDO_DOCUMENTACAO", "color": "sky"}),
]


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def gql(q, v=None):
    return http("POST", "/metadata", {"query": q, "variables": v or {}})


def campos():
    r = gql('{ objects(paging:{first:300}) { edges { node { nameSingular fields(paging:{first:400}) { edges { node { id name options } } } } } } }')
    if "errors" in r:
        raise SystemExit("ERRO ao ler metadados: " + str(r["errors"])[:400])
    achados = {}
    for e in r["data"]["objects"]["edges"]:
        for f in e["node"]["fields"]["edges"]:
            achados[(e["node"]["nameSingular"], f["node"]["name"])] = f["node"]
    return achados


def com_nova(opcoes, depois_de, nova):
    if any(o["value"] == nova["value"] for o in opcoes):
        return None
    if not any(o["value"] == depois_de for o in opcoes):
        raise SystemExit(f"falta a opção {depois_de}")
    saida = []
    for o in sorted(opcoes, key=lambda o: o["position"]):
        saida.append(dict(o))
        if o["value"] == depois_de:
            saida.append(dict(nova))
    for i, o in enumerate(saida):
        o["position"] = i
    return saida


def em_uso(plural, campo, valor):
    r = http("GET", f"/rest/{plural}?limit=1&filter=" + urllib.parse.quote(f"{campo}[eq]:{valor}"))
    return bool((r.get("data") or {}).get(plural))


def gravar(fid, opcoes):
    r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
            {"i": {"id": fid, "update": {"options": opcoes}}})
    if "errors" in r:
        raise SystemExit("ERRO ao gravar opções: " + str(r["errors"])[:400])


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer"):
        sys.exit(__doc__)
    todos = campos()
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    for objeto, plural, campo, depois_de, nova in MUDANCAS:
        f = todos.get((objeto, campo))
        if not f:
            print(f"{objeto}.{campo}: não existe neste workspace (pula)")
            continue
        tem = any(o["value"] == nova["value"] for o in f["options"])
        if modo == "desfazer":
            if not tem:
                print(f"{objeto}.{campo}: {nova['value']} já não existe")
                continue
            if em_uso(plural, campo, nova["value"]):
                print(f"{objeto}.{campo}: {nova['value']} está em uso — NÃO removido (mova os registros antes)")
                continue
            restantes = [dict(o) for o in sorted(f["options"], key=lambda o: o["position"]) if o["value"] != nova["value"]]
            for i, o in enumerate(restantes):
                o["position"] = i
            gravar(f["id"], restantes)
            print(f"{objeto}.{campo}: {nova['value']} removido")
            continue
        opcoes = com_nova(f["options"], depois_de, nova)
        if opcoes is None:
            print(f"{objeto}.{campo}: {nova['value']} já existe")
            continue
        print(f"{objeto}.{campo}: + {nova['label']} depois de {depois_de} -> " + " | ".join(o["label"] for o in opcoes))
        if modo == "aplicar":
            bkp.setdefault(f"{objeto}.{campo}", {"options": f["options"], "quando": datetime.now().isoformat(timespec="seconds")})
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            gravar(f["id"], opcoes)
            print("    ok")


if __name__ == "__main__":
    main()
