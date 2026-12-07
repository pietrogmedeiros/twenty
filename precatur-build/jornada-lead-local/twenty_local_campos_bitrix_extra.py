"""Dois campos do Bitrix que estavam só na nota "Dados do Bitrix" ganham campo próprio na Negociação:
  criadoPorBitrix  "Criado por (Bitrix)"           quem criou o card (CREATED_BY_ID; atribuição da SDR)
  idExterno        "ID externo (Callix/WhatsApp)"  UF_CRM_ID_EXTERNO (chave da conversa no Callix/Chatwoot/n8n)
Atenção ao ler "Criado por": leads criados por integração aparecem com o usuário dono do webhook.

Plano de preenchimento: backups_twenty/campos_bitrix_extra.json (backup do Bitrix de 01/12 ×
negociacao.idBitrix; tem nomes de pessoas — NÃO vai para o git). Os ids do plano são os do PRD (e da
cópia local do PRD); em outro ambiente quase nada casa, e o "plano" mostra quantos existem.
O migrar.py já grava os dois campos numa migração nova.
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_campos_bitrix_extra.py plano|aplicar|desfazer [caminho_do_plano.json]
  aplicar  = cria os campos que faltam (mesmo sem o plano) e preenche só onde o campo está VAZIO:
             não sobrescreve valor já gravado e retoma de onde parou se for interrompido.
  desfazer = APAGA os dois campos e TODOS os valores deles (inclusive os gravados depois pela
             migração ou à mão). Sem backup: use só se for mesmo descartar os campos.
"""
import collections
import json
import os
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

CAMPOS = [
    {"type": "TEXT", "name": "criadoPorBitrix", "label": "Criado por (Bitrix)", "icon": "IconUserPlus", "isNullable": True,
     "description": "Quem criou o card no Bitrix (lead criado por integração aparece com o usuário do webhook)."},
    {"type": "TEXT", "name": "idExterno", "label": "ID externo (Callix/WhatsApp)", "icon": "IconLink", "isNullable": True,
     "description": "ID Externo do Bitrix (UF_CRM_ID_EXTERNO): liga o card à conversa no Callix/Chatwoot."},
]
NOMES = [c["name"] for c in CAMPOS]
LOTE = 200  # ids por filtro "in"


def post(caminho, q, v=None):
    # A API aceita ~100 chamadas por minuto: ritmo de 1 por 0,7 s; limite ou queda de conexão = espera e repete
    for _ in range(6):
        time.sleep(0.7)
        rq = urllib.request.Request(URL + caminho, data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                    headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
        try:
            r = json.load(urllib.request.urlopen(rq, timeout=180))
        except urllib.error.HTTPError as e:
            sys.exit("erro HTTP: " + e.read().decode()[:600])
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            print(f"  conexão falhou ({e}); tentando de novo em 15 s...", flush=True)
            time.sleep(15)
            continue
        if "errors" in r and "LIMIT_REACHED" in json.dumps(r["errors"]):
            print("  limite de chamadas: esperando 60 s...", flush=True)
            time.sleep(60)
            continue
        if "errors" in r:
            sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
        return r["data"]
    sys.exit("falhas repetidas; rode de novo depois (o script retoma de onde parou)")


def campos_atuais():
    d = post("/metadata", '{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) '
                          '{ edges { node { id name } } } } } } }')
    o = next(e["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "negociacao")
    return o["id"], {f["node"]["name"]: f["node"]["id"] for f in o["fields"]["edges"]}


def valores_atuais(ids, com_campos):
    """{id: {campo: valor}} das negociações do plano que existem neste ambiente."""
    sel = " ".join(NOMES) if com_campos else ""
    atuais = {}
    for i in range(0, len(ids), LOTE):
        d = post("/graphql", "query($f: NegociacaoFilterInput){ negociacoes(filter:$f, first:200){ edges{ node{ id %s } } } }" % sel,
                 {"f": {"id": {"in": ids[i:i + LOTE]}}})
        for e in d["negociacoes"]["edges"]:
            atuais[e["node"]["id"]] = e["node"]
    return atuais


def vazio(v):
    return v is None or str(v).strip() == ""


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer"):
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")
    caminho = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, "backups_twenty", "campos_bitrix_extra.json")
    obj_id, existentes = campos_atuais()
    for c in CAMPOS:
        print(f"negociacao.{c['name']}: {'existe' if c['name'] in existentes else 'a criar'}")

    if modo == "desfazer":
        for c in CAMPOS:
            if c["name"] in existentes:
                post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                     {"i": {"id": existentes[c["name"]], "update": {"isActive": False}}})
                post("/metadata", "mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }",
                     {"i": {"id": existentes[c["name"]]}})
                print("apagado:", c["name"])
        return

    if modo == "aplicar":
        for c in CAMPOS:
            if c["name"] not in existentes:
                post("/metadata", "mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }",
                     {"i": {"field": {**c, "objectMetadataId": obj_id}}})
                print("criado:", c["name"])
        existentes = {**existentes, **{n: True for n in NOMES}}

    if not os.path.exists(caminho):
        print(f"sem o plano ({caminho}): campos {'criados' if modo == 'aplicar' else 'conferidos'}, nada a preencher.")
        return
    plano = json.load(open(caminho, encoding="utf-8"))["negociacoes"]
    atuais = valores_atuais(list(plano), all(n in existentes for n in NOMES))
    print(f"plano: {len(plano)} negociações; {len(atuais)} existem neste ambiente")
    pendentes = {n: {nid: plano[nid][n] for nid in atuais
                     if plano[nid].get(n) and vazio(atuais[nid].get(n))} for n in NOMES}
    for n in NOMES:
        print(f"  {n}: {len(pendentes[n])} a preencher (vazios hoje)")
    if modo == "plano":
        return

    # Criado por: mesmo nome para muitos registros -> um updateMany por nome (filtro só por id: o filtro
    # de texto vazio dá "Data validation error"; os ids já são só os que estão vazios)
    grupos = collections.defaultdict(list)
    for nid, v in pendentes["criadoPorBitrix"].items():
        grupos[v].append(nid)
    feitos = 0
    for valor, ids in grupos.items():
        for i in range(0, len(ids), LOTE):
            d = post("/graphql", "mutation($f: NegociacaoFilterInput!, $d: NegociacaoUpdateInput!)"
                                 "{ updateNegociacoes(filter:$f, data:$d){ id } }",
                     {"f": {"id": {"in": ids[i:i + LOTE]}}, "d": {"criadoPorBitrix": valor}})
            feitos += len(d["updateNegociacoes"])
    print("Criado por preenchido em", feitos, flush=True)

    # ID externo: valor diferente por registro -> uma chamada cada (a API não aceita a mesma mutação
    # repetida numa requisição). ~2.300 registros ≈ 30 min.
    feitos = 0
    for nid, v in pendentes["idExterno"].items():
        post("/graphql", "mutation($id: UUID!, $d: NegociacaoUpdateInput!){ updateNegociacao(id:$id, data:$d){ id } }",
             {"id": nid, "d": {"idExterno": v}})
        feitos += 1
        if feitos % 200 == 0:
            print(f"  idExterno: {feitos}/{len(pendentes['idExterno'])}", flush=True)
    print("ID externo preenchido em", feitos)


if __name__ == "__main__":
    main()
