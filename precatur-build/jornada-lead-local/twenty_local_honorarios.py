"""Honorários da Análise jurídica: campo novo "Honorários contratuais (R$)" (honorariosContratuaisValor),
preenchido pela pré-análise (memorial da calculadora: % × valor BRUTO atualizado) ou digitado pelo
advogado quando a conta foi feita fora da calculadora.
Não é calculado no CRM: o "Cálculo atualizado" já é o LÍQUIDO (PSS, IR e honorários descontados), então
% × cálculo atualizado daria um valor errado. Workflows e agentes de IA não gravam o campo (trava no
módulo precatur-honorarios); a integração da pré-análise grava com chave de API.
O antigo "Cálculo de honorários" (calculoHonorarios, vazio em todas as análises) é desativado.
Ambientes onde o campo já foi criado "não editável": rodar twenty_local_honorarios_editavel.py.
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_honorarios.py plano|aplicar|desfazer
  desfazer = reativa o antigo e APAGA o campo novo com TODOS os valores (inclusive os gravados pela
             pré-análise). Sem backup: use só se for mesmo descartar o campo.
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

# mesma descrição do twenty_local_honorarios_editavel.py
DESCRICAO = ("Vem da calculadora (pré-análise): % de honorários contratuais × valor bruto atualizado. "
             "Se a conta foi feita fora da calculadora, digite aqui.")
NOVO = {
    "type": "CURRENCY", "name": "honorariosContratuaisValor", "label": "Honorários contratuais (R$)",
    "icon": "IconCash", "isUIEditable": True, "isNullable": True, "description": DESCRICAO,
    "settings": {"format": "full", "decimals": 2},
    "defaultValue": {"amountMicros": None, "currencyCode": "'BRL'"},
}
ANTIGO = "calculoHonorarios"
# Rótulo/descrição originais do antigo (para o desfazer)
ANTIGO_ORIGINAL = {"label": "Cálculo de honorários", "description": "Valor dos honorários calculado pelo jurídico"}


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        r = {"errors": [e.read().decode()[:600]]}
    if "errors" in r:
        sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
    return r["data"]


def estado():
    d = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) '
            '{ edges { node { id name label description isActive isUIEditable } } } } } } }')
    obj = next((e["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "analiseJuridica"), None)
    if obj is None:
        sys.exit("objeto analiseJuridica não existe neste ambiente")
    return obj["id"], {f["node"]["name"]: f["node"] for f in obj["fields"]["edges"]}


def atualizar(campo_id, dados):
    return gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id name label isActive } }",
               {"i": {"id": campo_id, "update": dados}})["updateOneField"]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    obj_id, campos = estado()
    novo, antigo = campos.get(NOVO["name"]), campos.get(ANTIGO)
    print(f"{NOVO['name']}: {'existe' if novo else 'a criar'}"
          + (f" (editável na tela = {novo['isUIEditable']})" if novo else ""))
    print(f"{ANTIGO}: " + (f"{antigo['label']!r}, ativo = {antigo['isActive']}" if antigo else "não existe"))
    if modo == "plano":
        return
    if modo == "aplicar":
        if not novo:
            r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name isUIEditable } }",
                    {"i": {"field": {**NOVO, "objectMetadataId": obj_id}}})
            print("criado:", r["createOneField"])
        elif not novo["isUIEditable"] or novo["description"] != DESCRICAO:
            # campo criado antes de 13/12 ("não editável"): quem muda flag e descrição JUNTOS, com backup,
            # é o twenty_local_honorarios_editavel.py; trocar só a descrição aqui deixaria "digite aqui"
            # num campo travado
            print("campo já existe com a configuração antiga: rodar twenty_local_honorarios_editavel.py")
        if antigo and antigo["isActive"]:
            atualizar(antigo["id"], ANTIGO_ORIGINAL)
            print("desativado:", atualizar(antigo["id"], {"isActive": False}))
    elif modo == "desfazer":
        if antigo and not antigo["isActive"]:
            print("reativado:", atualizar(antigo["id"], {"isActive": True}))
        if novo:
            atualizar(novo["id"], {"isActive": False})
            gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": novo["id"]}})
            print("apagado:", NOVO["name"])
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
