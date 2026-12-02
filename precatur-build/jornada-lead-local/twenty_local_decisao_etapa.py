"""Decisão jurídica no negócio mostra a etapa da análise (local, HML ou PRD: --ambiente) — dados, não código.

Antes, durante a Due e a Análise definitiva o negócio voltava a mostrar "Aguardando jurídico".
O que faz (modo aplicar):
  1. Negociação > decisaoJuridica: "AGUARDANDO" passa a se chamar "Aguardando pré-análise" e ganha
     duas opções depois de "Pré-análise finalizada": AGUARDANDO_DUE e AGUARDANDO_ANALISE_DEFINITIVA.
  2. Corrige os negócios já gravados: análise mais recente em Due ou Análise definitiva e negócio
     ainda com "AGUARDANDO" passa para a opção nova.

Ordem: rodar ANTES do código novo (o servidor grava as opções novas; sem elas a gravação falha).
Pode rodar de novo depois do deploy para pegar algum negócio que mudou no meio (é idempotente).

Uso:  python -I twenty_local_decisao_etapa.py plano|aplicar|desfazer
O desfazer volta os negócios para AGUARDANDO, remove as duas opções e devolve o rótulo antigo.
Fora do local, gravar exige --sim (ver _ambiente.py). Backup em backups_twenty/<amb>/decisao_etapa_antes.json.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
KEY = cfg["TWENTY_API_KEY"]
BKP = os.path.join(PASTA_BACKUP, "decisao_etapa_antes.json")

AGUARDANDO = "AGUARDANDO"
ROTULO_PRE = "Aguardando pré-análise"
DEPOIS_DE = "PRE_ANALISE_FINALIZADA"
NOVAS = [
    {"label": "Aguardando Due", "value": "AGUARDANDO_DUE", "color": "orange"},
    {"label": "Aguardando análise definitiva", "value": "AGUARDANDO_ANALISE_DEFINITIVA", "color": "blue"},
]
ETAPA_PARA_DECISAO = {"DUE": "AGUARDANDO_DUE", "ANALISE_DEFINITIVA": "AGUARDANDO_ANALISE_DEFINITIVA"}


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


def campo():
    r = gql('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:300}) { edges { node { id name options } } } } } } }')
    if "errors" in r:
        raise SystemExit("ERRO ao ler metadados: " + str(r["errors"])[:400])
    for e in r["data"]["objects"]["edges"]:
        if e["node"]["nameSingular"] == "negociacao":
            for f in e["node"]["fields"]["edges"]:
                if f["node"]["name"] == "decisaoJuridica":
                    return f["node"]
    raise SystemExit("negociacao.decisaoJuridica não existe neste workspace (Salvador não tem jurídico).")


def opcoes_aplicadas(opcoes):
    valores = {o["value"] for o in opcoes}
    if DEPOIS_DE not in valores:
        raise SystemExit("falta a opção PRE_ANALISE_FINALIZADA: rode antes o twenty_local_pre_analise_finalizada.py")
    saida = []
    for o in sorted(opcoes, key=lambda o: o["position"]):
        o = dict(o)
        if o["value"] == AGUARDANDO:
            o["label"] = ROTULO_PRE
        saida.append(o)
        if o["value"] == DEPOIS_DE:
            saida += [dict(n, position=0) for n in NOVAS if n["value"] not in valores]
    for i, o in enumerate(saida):
        o["position"] = i
    return saida


def opcoes_desfeitas(opcoes, rotulo_antigo):
    novos = {n["value"] for n in NOVAS}
    saida = []
    for o in sorted(opcoes, key=lambda o: o["position"]):
        if o["value"] in novos:
            continue
        o = dict(o)
        if o["value"] == AGUARDANDO and rotulo_antigo:
            o["label"] = rotulo_antigo
        saida.append(o)
    for i, o in enumerate(saida):
        o["position"] = i
    return saida


def mesmas(a, b):
    chave = lambda os_: [(o["value"], o["label"], o["position"]) for o in sorted(os_, key=lambda o: o["position"])]
    return chave(a) == chave(b)


def listar(objeto, filtro):
    """Todos os registros do filtro (REST, paginado)."""
    itens, cursor = [], None
    while True:
        q = "limit=200&filter=" + urllib.parse.quote(filtro)
        if cursor:
            q += "&starting_after=" + urllib.parse.quote(cursor)
        r = http("GET", f"/rest/{objeto}?{q}")
        if "errors" in r:
            raise SystemExit(f"ERRO ao listar {objeto}: " + str(r["errors"])[:400])
        itens += r["data"][objeto]
        info = r.get("pageInfo") or {}
        if not info.get("hasNextPage") or not info.get("endCursor"):
            return itens
        cursor = info["endCursor"]


def correcoes():
    """(negócio, decisão nova) para os negócios com AGUARDANDO cuja análise mais recente está em Due/Definitiva."""
    todas = listar("analisesJuridicas", "negociacaoId[is]:NOT_NULL")
    ultima = {}
    for a in todas:
        nid = a.get("negociacaoId")
        if nid and (nid not in ultima or a["createdAt"] > ultima[nid]["createdAt"]):
            ultima[nid] = a
    aguardando = {n["id"]: n for n in listar("negociacoes", f"decisaoJuridica[eq]:{AGUARDANDO}")}
    return [(aguardando[nid], ETAPA_PARA_DECISAO[a["status"]]) for nid, a in ultima.items()
            if nid in aguardando and a["status"] in ETAPA_PARA_DECISAO]


def gravar_decisao(nid, valor):
    r = http("PATCH", f"/rest/negociacoes/{nid}", {"decisaoJuridica": valor})
    return None if "errors" not in r else str(r["errors"])[:300]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer"):
        sys.exit(__doc__)
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    f = campo()

    if modo == "desfazer":
        negocios = []
        for n in NOVAS:
            if any(o["value"] == n["value"] for o in f["options"]):
                negocios += listar("negociacoes", f"decisaoJuridica[eq]:{n['value']}")
        print(f"negócios a voltar para AGUARDANDO: {len(negocios)}")
        for n in negocios:
            erro = gravar_decisao(n["id"], AGUARDANDO)
            if erro:
                print("   ERRO", n["id"], erro)
        rotulo = next((o["label"] for o in (bkp.get("options") or []) if o["value"] == AGUARDANDO), None)
        novas = opcoes_desfeitas(f["options"], rotulo)
        if mesmas(novas, f["options"]):
            print("decisaoJuridica: já está como antes")
            return
        r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": f["id"], "update": {"options": novas}}})
        print("decisaoJuridica: opções devolvidas", "ERRO " + str(r["errors"])[:400] if "errors" in r else "ok")
        return

    novas = opcoes_aplicadas(f["options"])
    if mesmas(novas, f["options"]):
        print("decisaoJuridica: já está como deve")
    else:
        print(f"decisaoJuridica: {len(f['options'])} -> {len(novas)} opções; " + " | ".join(o["label"] for o in novas))
        if modo == "aplicar":
            if "options" not in bkp:
                bkp = {"options": f["options"], "quando": datetime.now().isoformat(timespec="seconds")}
                json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": f["id"], "update": {"options": novas}}})
            if "errors" in r:
                raise SystemExit("ERRO ao gravar opções: " + str(r["errors"])[:400])
            print("    ok")

    lista = correcoes()
    por_valor = {}
    for _, v in lista:
        por_valor[v] = por_valor.get(v, 0) + 1
    print(f"negócios com 'Aguardando' e análise em Due/Definitiva: {len(lista)} {por_valor or ''}")
    if modo != "aplicar":
        return
    erros = 0
    for n, valor in lista:
        erro = gravar_decisao(n["id"], valor)
        if erro:
            erros += 1
            print("   ERRO", n["id"], n.get("name"), erro)
    print(f"    corrigidos: {len(lista) - erros}, erros: {erros}")


if __name__ == "__main__":
    main()
