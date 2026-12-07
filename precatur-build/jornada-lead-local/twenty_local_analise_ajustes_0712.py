"""Ajustes da Análise jurídica de 07/12 que não são seções do painel (as seções ficam no twenty_local_secoes.py):

1. Regra "Pré-análise finalizada" passa a exigir só o Cálculo atualizado. O deságio é do Comercial
   (fica na negociação), então "Deságio aplicado %" saiu da análise e não pode mais travar a etapa.
2. "Risco" sai do cartão do "Kanban Jurídico por Status" (o campo não é mais usado; todas as análises
   estavam no padrão "Médio").
3. "Valor líquido estimado" é desativado (vazio em todas; duplicava o "Cálculo atualizado", que já é o
   líquido da pré-análise e passa a se chamar "Valor líquido (pré-análise)" no twenty_local_secoes.py).
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_analise_ajustes_0712.py plano|aplicar|desfazer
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

REGRA_ETAPA = "PRE_ANALISE_FINALIZADA"
REGRA_NOVA = {"requiredFieldNames": ["calculoAtualizadoValor"],
              "name": "Análise Jurídica → Pré-análise finalizada (valor atualizado)"}
KANBAN = "Kanban Jurídico por Status"
CAMPO_OCULTO_NO_CARTAO = "risco"
BKP_PREFIXO = "analise_ajustes_0712_antes_"
CAMPO_DESATIVAR = "valorLiquidoEstimado"


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        sys.exit(f"erro HTTP {metodo} {caminho}: " + e.read().decode()[:500])


def meta(q, v=None):
    r = http("POST", "/metadata", {"query": q, "variables": v or {}})
    if "errors" in r:
        sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:500])
    return r["data"]


def regra():
    regras = http("GET", "/rest/regrasEtapa?limit=200")["data"]["regrasEtapa"]
    achadas = [r for r in regras if r.get("objectNameSingular") == "analiseJuridica"
               and r.get("stageFieldName") == "status" and r.get("stageValue") == REGRA_ETAPA]
    if len(achadas) != 1:
        sys.exit(f"esperava 1 regra analiseJuridica/{REGRA_ETAPA}, achei {len(achadas)}")
    return achadas[0]


def campo_no_cartao():
    objs = meta('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) '
                '{ edges { node { id name } } } } } } }')
    o = next(e["node"] for e in objs["objects"]["edges"] if e["node"]["nameSingular"] == "analiseJuridica")
    campo_id = next(f["node"]["id"] for f in o["fields"]["edges"] if f["node"]["name"] == CAMPO_OCULTO_NO_CARTAO)
    vistas = [v for v in meta("{ getViews { id name objectMetadataId viewFields { id fieldMetadataId isVisible } } }")["getViews"]
              if v["objectMetadataId"] == o["id"] and v["name"] == KANBAN]
    if len(vistas) != 1:
        sys.exit(f"esperava 1 visão '{KANBAN}', achei {len(vistas)}")
    return next((vf for vf in vistas[0]["viewFields"] if vf["fieldMetadataId"] == campo_id), None)


def campo_a_desativar():
    objs = meta('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:500}) '
                '{ edges { node { id name isActive } } } } } } }')
    o = next(e["node"] for e in objs["objects"]["edges"] if e["node"]["nameSingular"] == "analiseJuridica")
    return next((f["node"] for f in o["fields"]["edges"] if f["node"]["name"] == CAMPO_DESATIVAR), None)


def ativar(campo, ativo):
    return meta("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id name isActive } }",
                {"i": {"id": campo["id"], "update": {"isActive": ativo}}})["updateOneField"]


def mostrar_no_cartao(vf, visivel):
    return meta("mutation($i: UpdateViewFieldInput!){ updateViewField(input:$i){ id isVisible } }",
                {"i": {"id": vf["id"], "update": {"isVisible": visivel}}})["updateViewField"]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    r, vf, cd = regra(), campo_no_cartao(), campo_a_desativar()
    print(f"regra {REGRA_ETAPA}: exige {r['requiredFieldNames']} -> {REGRA_NOVA['requiredFieldNames']}")
    print(f"'{CAMPO_OCULTO_NO_CARTAO}' no cartão do '{KANBAN}': " + ("não está na visão" if vf is None else f"visível = {vf['isVisible']}"))
    print(f"campo {CAMPO_DESATIVAR}: " + ("não existe" if cd is None else f"ativo = {cd['isActive']}"))
    if modo == "plano":
        return
    if modo == "aplicar":
        arq = os.path.join(PASTA_BACKUP, f"{BKP_PREFIXO}{datetime.now():%Y%m%d_%H%M%S}.json")
        json.dump({"regra": {k: r[k] for k in ("id", "name", "requiredFieldNames")},
                   "cartao": vf, "campo_desativado_ativo": cd["isActive"] if cd else None},
                  open(arq, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("backup:", arq)
        http("PATCH", f"/rest/regrasEtapa/{r['id']}", REGRA_NOVA)
        print("regra atualizada")
        if vf and vf["isVisible"]:
            print("cartão:", mostrar_no_cartao(vf, False))
        if cd and cd["isActive"]:
            print("desativado:", ativar(cd, False))
    elif modo == "desfazer":
        fs = sorted(x for x in os.listdir(PASTA_BACKUP) if x.startswith(BKP_PREFIXO))
        if not fs:
            sys.exit("sem backup; nada a desfazer")
        ant = json.load(open(os.path.join(PASTA_BACKUP, fs[0]), encoding="utf-8"))
        http("PATCH", f"/rest/regrasEtapa/{ant['regra']['id']}",
             {"requiredFieldNames": ant["regra"]["requiredFieldNames"], "name": ant["regra"]["name"]})
        print("regra voltou para", ant["regra"]["requiredFieldNames"])
        if ant.get("cartao") and vf:
            print("cartão:", mostrar_no_cartao(vf, ant["cartao"]["isVisible"]))
        # Só reativa se estava ativo antes (backups antigos sem a chave: assume que estava)
        if cd and not cd["isActive"] and ant.get("campo_desativado_ativo", True):
            print("reativado:", ativar(cd, True))
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
