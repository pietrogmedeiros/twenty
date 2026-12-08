"""Origem do lead = QUEM trouxe; Canal = POR ONDE veio (decisão do Victor, 07/12).

  origemLead   "Origem do lead"  lista de nomes (SELECT): escolhido na lista, sem digitação, e guarda também
                                 quem já saiu da empresa (uma relação com o usuário do CRM perderia o crédito
                                 de quem não tem mais conta — 27% do histórico). Entrou alguém novo: um admin
                                 acrescenta o nome nas opções do campo (ou roda este script com o plano novo).
  canalOrigem  "Canal/origem" -> "Canal"  (só o rótulo muda; o nome interno e as opções ficam).

Os nomes NÃO ficam neste código (repositório público): vêm do plano
backups_twenty/origem_lead_historico.json (fora do git), que traz as opções e o histórico:
  - SDR que qualificou, pela base da Callix no warehouse (ligação ou follow-up);
  - pessoa da casa escrita no "Origem do lead" do Bitrix ("BERNARDO", "Captação - ALINE", "PARCEIRO / TATIANE"),
    inclusive lead de marketing/evento repassado a um closer ("MARKETING HENRIQUE"): o crédito é do closer.
  Fica vazio: só canal (Iara, evento sem nome), parceiro externo e texto com mais de uma pessoa possível —
  os ambíguos vão para "duvidas" no plano, para decidir à mão.

Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_origem_lead.py plano|aplicar|desfazer [caminho_do_plano.json]
  aplicar  = cria o campo (ou acrescenta as opções que faltam), troca o rótulo do canal e preenche só os
             negócios em que a Origem do lead está VAZIA (não sobrescreve; retoma se interrompido).
  desfazer = APAGA o campo Origem do lead com TODOS os valores e volta o rótulo "Canal/origem".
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
NOME = "origemLead"
CANAL = "canalOrigem"
ROTULO_CANAL = {"antes": "Canal/origem", "depois": "Canal"}
CORES = ["blue", "green", "purple", "orange", "turquoise", "pink", "sky", "yellow", "red", "gray"]
LOTE = 200


def post(caminho, q, v=None):
    # ~100 chamadas por minuto: ritmo de 1 por 0,7 s; limite ou queda de conexão = espera e repete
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


def estado():
    d = post("/metadata", '{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) '
                          '{ edges { node { id name label type isActive options } } } } } } }')
    o = next(e["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "negociacao")
    return o["id"], {f["node"]["name"]: f["node"] for f in o["fields"]["edges"]}


def rotular(campo, rotulo):
    post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
         {"i": {"id": campo["id"], "update": {"label": rotulo, "isLabelSyncedWithName": False}}})
    print(f"rótulo de {campo['name']}: {campo['label']!r} -> {rotulo!r}")


def opcoes_novas(atuais, desejadas):
    """Opções atuais (com id, para o Twenty não recriar) + as que faltam, no fim da lista."""
    tem = {o["value"] for o in atuais}
    saida = [{k: o[k] for k in ("id", "value", "label", "color", "position")} for o in atuais]
    for o in desejadas:
        if o["value"] not in tem:
            pos = len(saida)
            saida.append({"value": o["value"], "label": o["label"], "color": CORES[pos % len(CORES)], "position": pos})
    return saida


def vazios(ids):
    """Ids (do plano) que existem neste ambiente e estão com a Origem do lead vazia."""
    saida = []
    for i in range(0, len(ids), LOTE):
        d = post("/graphql", "query($f: NegociacaoFilterInput){ negociacoes(filter:$f, first:200){ edges{ node{ id %s } } } }" % NOME,
                 {"f": {"id": {"in": ids[i:i + LOTE]}}})
        saida += [e["node"]["id"] for e in d["negociacoes"]["edges"] if not e["node"].get(NOME)]
    return saida


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer"):
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")
    caminho = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, "backups_twenty", "origem_lead_historico.json")
    neg_id, campos = estado()
    origem, canal = campos.get(NOME), campos.get(CANAL)
    print(f"{NOME}: " + (f"existe ({origem['type']}, {len(origem['options'] or [])} opções)" if origem else "a criar"))
    print(f"{CANAL}: " + (f"rótulo atual {canal['label']!r}" if canal else "NÃO EXISTE"))

    if modo == "desfazer":
        if origem:
            post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                 {"i": {"id": origem["id"], "update": {"isActive": False}}})
            post("/metadata", "mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": origem["id"]}})
            print("apagado:", NOME)
        if canal and canal["label"] != ROTULO_CANAL["antes"]:
            rotular(canal, ROTULO_CANAL["antes"])
        return

    if origem and origem["type"] != "SELECT":
        sys.exit(f"{NOME} existe como {origem['type']} (versão antiga do script): rode 'desfazer' antes")
    if not os.path.exists(caminho):
        sys.exit(f"sem o plano ({caminho}): as opções (nomes) vêm dele. Peça o arquivo ao Victor.")
    plano = json.load(open(caminho, encoding="utf-8"))
    desejadas, historico = plano["opcoes"], plano["negociacoes"]
    faltam = [o["label"] for o in desejadas if o["value"] not in {x["value"] for x in (origem or {}).get("options") or []}]
    print(f"opções: {len(desejadas)} no plano, {len(faltam)} a acrescentar")
    pendentes = vazios(list(historico)) if origem else [i for i in historico]
    print(f"histórico: {len(historico)} negócios no plano; {len(pendentes)} a preencher (vazios hoje"
          + (")" if origem else "; o campo ainda não existe, então não dá para conferir quantos existem aqui)"))
    print(f"dúvidas (não preenchidas): {len(plano.get('duvidas', []))}")
    if modo == "plano":
        return

    if not origem:
        ops = opcoes_novas([], desejadas)
        post("/metadata", "mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }", {"i": {"field": {
            "objectMetadataId": neg_id, "type": "SELECT", "name": NOME, "label": "Origem do lead", "icon": "IconUserStar",
            "isNullable": True, "options": ops,
            "description": "Quem trouxe o lead (SDR, closer, diretor...). Por onde ele veio fica em Canal."}}})
        print("criado:", NOME, f"({len(ops)} opções)")
        pendentes = vazios(list(historico))
    elif faltam:
        post("/metadata", "mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
             {"i": {"id": origem["id"], "update": {"options": opcoes_novas(origem["options"] or [], desejadas)}}})
        print("opções acrescentadas:", len(faltam))
    if canal and canal["label"] != ROTULO_CANAL["depois"]:
        rotular(canal, ROTULO_CANAL["depois"])

    grupos = collections.defaultdict(list)
    for nid in pendentes:
        grupos[historico[nid]].append(nid)
    feitos = 0
    for valor, ids in grupos.items():
        for i in range(0, len(ids), LOTE):
            d = post("/graphql", "mutation($f: NegociacaoFilterInput!, $d: NegociacaoUpdateInput!)"
                                 "{ updateNegociacoes(filter:$f, data:$d){ id } }",
                     {"f": {"id": {"in": ids[i:i + LOTE]}}, "d": {NOME: valor}})
            feitos += len(d["updateNegociacoes"])
    print("Origem do lead preenchida em", feitos)


if __name__ == "__main__":
    main()
