"""Campos de valor (CURRENCY) do Precatur: moeda padrão BRL e 2 casas decimais. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Sem isso o Twenty abre o campo em USD e não aceita centavos (casas decimais = 0).
Uso:  python -I twenty_local_moedas_brl.py plano|um|aplicar|desfazer
  um       = só o 1º campo (teste)
  desfazer = volta settings/defaultValue ao que estava (backup em backups_twenty/moedas_antes.json)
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
BKP = os.path.join(PASTA_BACKUP, "moedas_antes.json")
OBJETOS = ["negociacao", "analiseJuridica", "precatorio", "pagamento", "acompanhamentoPosCompra", "direitoCreditorio"]
NOVO_SETTINGS = {"decimals": 2, "format": "full"}
NOVO_DEFAULT = {"amountMicros": None, "currencyCode": "'BRL'"}


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:500]]}


def campos():
    r = gql('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:300}) { edges { node { id name label type settings defaultValue isSystem } } } } } } }')
    saida = []
    for e in r["data"]["objects"]["edges"]:
        o = e["node"]
        if o["nameSingular"] not in OBJETOS:
            continue
        for f in o["fields"]["edges"]:
            n = f["node"]
            if n["type"] == "CURRENCY" and not n["isSystem"]:
                saida.append({"objeto": o["nameSingular"], **n})
    return saida


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    lista = campos()
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    if modo == "um":
        lista = lista[:1]
    print(f"{len(lista)} campos de valor")
    for f in lista:
        chave = f"{f['objeto']}.{f['name']}"
        if modo == "desfazer":
            if chave not in bkp:
                continue
            upd = {"settings": bkp[chave]["settings"], "defaultValue": bkp[chave]["defaultValue"]}
        else:
            upd = {"settings": NOVO_SETTINGS, "defaultValue": NOVO_DEFAULT}
            if modo == "plano":
                print(f"  {chave}: settings {f['settings']} -> {NOVO_SETTINGS}; default {f['defaultValue']} -> BRL")
                continue
            bkp.setdefault(chave, {"settings": f["settings"], "defaultValue": f["defaultValue"]})
            os.makedirs(os.path.dirname(BKP), exist_ok=True)
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id settings defaultValue } }", {"i": {"id": f["id"], "update": upd}})
        print(f"  {chave}:", "ERRO " + str(r["errors"])[:300] if "errors" in r else f"ok {r['data']['updateOneField']['settings']} {r['data']['updateOneField']['defaultValue']}")


if __name__ == "__main__":
    main()
