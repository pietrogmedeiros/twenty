"""Dá ícone aos campos que não têm (campos antigos do Bitrix) — SOMENTE NO TWENTY LOCAL.

Uso:  python -I twenty_local_icones.py plano|aplicar|desfazer
Só mexe no campo "icon" de campos que hoje estão SEM ícone. desfazer volta a vazio.
"""
import json
import os
import sys
import urllib.error
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: só roda contra o Twenty local (localhost).")

ICONES = {
    "negociacao": {
        "percentualDesembolso": "IconPercentage", "cessionario": "IconUserCheck",
        "certidaoCasamentoNascimento": "IconFileCertificate", "valorCedente": "IconCash",
        "enteDevedor": "IconBuildingBank", "dadosBancarios": "IconCreditCard",
        "consideracoes": "IconMessageCircle", "propostaInicial": "IconCoin",
        "confirmacaoDiretorComercial": "IconShieldCheck", "valorOficio": "IconReportMoney",
        "comprovanteResidencia": "IconHome", "numeroPrecatorio": "IconHash",
        "nomeCedente": "IconUser", "contraProposta": "IconCurrencyDollar",
        "valorDesembolso": "IconCashBanknote", "numeroProcesso": "IconGavel",
        "valorComissao": "IconReceipt", "aceite": "IconCheckbox",
        "informativoCessao": "IconFileDescription", "resposta": "IconMessage",
        "identidadeCnh": "IconId", "telefone": "IconPhone",
    },
    "analiseJuridica": {
        "natureza": "IconTag", "previsaoPagamentoAno": "IconCalendar",
        "protocolo": "IconHash", "honorariosContratuaisPercentual": "IconPercentage",
        "anoOrcamentario": "IconCalendar", "pendenciasProvidenciar": "IconClipboardList",
        "regime": "IconScale", "numeroOficio": "IconFileText",
        "observacoesPreAnalise": "IconNotes", "calculoAtualizadoValor": "IconCash",
    },
}


def gql(q, v=None):
    b = {"query": q}
    if v:
        b["variables"] = v
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps(b).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:400]]}


modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
r = gql('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:500}) { edges { node { id name icon } } } } } } }')
ok = erro = 0
for e in r["data"]["objects"]["edges"]:
    o = e["node"]
    mapa = ICONES.get(o["nameSingular"])
    if not mapa:
        continue
    campos = {f["node"]["name"]: f["node"] for f in o["fields"]["edges"]}
    for nome, icone in mapa.items():
        f = campos.get(nome)
        if not f:
            print("campo não encontrado:", o["nameSingular"], nome); continue
        if modo == "desfazer":
            alvo = None if f["icon"] == icone else "__nada__"
            if f["icon"] != icone:
                continue
            novo = ""
        else:
            if f["icon"]:
                continue  # já tem ícone: não mexe
            novo = icone
        print(f"{o['nameSingular']:24s} {nome:32s} -> {novo or '(vazio)'}")
        if modo == "plano":
            continue
        r2 = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id icon } }", {"i": {"id": f["id"], "update": {"icon": novo}}})
        if "errors" in r2:
            erro += 1; print("   ERRO", str(r2["errors"])[:200])
        else:
            ok += 1
print(f"feito: {ok} ok, {erro} erros")
