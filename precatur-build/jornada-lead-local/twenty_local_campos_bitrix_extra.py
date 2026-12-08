"""ID externo do Bitrix ganha campo próprio na Negociação (estava só na nota "Dados do Bitrix"):
  idExterno  "ID externo (Callix/WhatsApp)"  UF_CRM_ID_EXTERNO (chave do lead no Callix/Chatwoot/n8n).
Serve para não duplicar lead (a integração confere o ID antes de criar) e para ligar o card à origem.

"Criado por (Bitrix)" (criadoPorBitrix) foi descartado em 07/12 (Victor): no Bitrix ele mostra a conta que
fez a integração (webhook) em mais da metade dos cards, então não diz quem trouxe o lead. Quem trouxe passa
a ser o campo "Origem do lead" (twenty_local_origem_lead.py). Se o campo existir, o "aplicar" o desativa.

Plano de preenchimento: backups_twenty/campos_bitrix_extra.json (backup do Bitrix de 01/12 ×
negociacao.idBitrix; NÃO vai para o git). Os ids do plano são os do PRD (e da cópia local do PRD); em outro
ambiente quase nada casa, e o "plano" mostra quantos existem. O migrar.py já grava o campo numa migração nova.
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_campos_bitrix_extra.py plano|aplicar|desfazer [caminho_do_plano.json]
  aplicar  = cria o campo se faltar (mesmo sem o plano), desativa o criadoPorBitrix e preenche só onde o
             ID externo está VAZIO: não sobrescreve valor já gravado e retoma de onde parou se interrompido.
  desfazer = APAGA o campo idExterno e TODOS os valores dele (inclusive os gravados depois pela
             migração, pelas integrações ou à mão). Sem backup: use só se for mesmo descartar o campo.
"""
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

CAMPO = {"type": "TEXT", "name": "idExterno", "label": "ID externo (Callix/WhatsApp)", "icon": "IconLink", "isNullable": True,
         "description": "ID Externo do Bitrix (UF_CRM_ID_EXTERNO): liga o card à conversa no Callix/Chatwoot."}
DESCARTADO = "criadoPorBitrix"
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
    """(id do objeto, {nome do campo: {id, isActive}}) da Negociação."""
    d = post("/metadata", '{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) '
                          '{ edges { node { id name isActive } } } } } } }')
    o = next(e["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "negociacao")
    return o["id"], {f["node"]["name"]: f["node"] for f in o["fields"]["edges"]}


def valores_atuais(ids, com_campo):
    """{id: {"idExterno": valor}} das negociações do plano que existem neste ambiente."""
    sel = CAMPO["name"] if com_campo else ""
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
    nome = CAMPO["name"]
    print(f"negociacao.{nome}: {'existe' if nome in existentes else 'a criar'}")
    descartado = existentes.get(DESCARTADO)
    print(f"negociacao.{DESCARTADO}: " + ("não existe" if not descartado else
                                        f"existe, ativo = {descartado['isActive']} (o aplicar desativa)"))

    if modo == "desfazer":
        if nome in existentes:
            post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                 {"i": {"id": existentes[nome]["id"], "update": {"isActive": False}}})
            post("/metadata", "mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }",
                 {"i": {"id": existentes[nome]["id"]}})
            print("apagado:", nome)
        return

    if modo == "aplicar":
        if nome not in existentes:
            post("/metadata", "mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }",
                 {"i": {"field": {**CAMPO, "objectMetadataId": obj_id}}})
            print("criado:", nome)
            existentes[nome] = {"isActive": True}
        if descartado and descartado["isActive"]:
            post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                 {"i": {"id": descartado["id"], "update": {"isActive": False}}})
            print("desativado:", DESCARTADO)

    if not os.path.exists(caminho):
        print(f"sem o plano ({caminho}): campo {'criado' if modo == 'aplicar' else 'conferido'}, nada a preencher.")
        return
    plano = json.load(open(caminho, encoding="utf-8"))["negociacoes"]
    atuais = valores_atuais(list(plano), nome in existentes)
    print(f"plano: {len(plano)} negociações; {len(atuais)} existem neste ambiente")
    pendentes = {nid: plano[nid][nome] for nid in atuais if plano[nid].get(nome) and vazio(atuais[nid].get(nome))}
    print(f"  {nome}: {len(pendentes)} a preencher (vazios hoje)")
    if modo == "plano":
        return

    # Valor diferente por registro -> uma chamada cada (a API não aceita a mesma mutação repetida numa
    # requisição). ~2.400 registros ≈ 30 min.
    feitos = 0
    for nid, v in pendentes.items():
        post("/graphql", "mutation($id: UUID!, $d: NegociacaoUpdateInput!){ updateNegociacao(id:$id, data:$d){ id } }",
             {"id": nid, "d": {nome: v}})
        feitos += 1
        if feitos % 200 == 0:
            print(f"  {nome}: {feitos}/{len(pendentes)}", flush=True)
    print("ID externo preenchido em", feitos)


if __name__ == "__main__":
    main()
