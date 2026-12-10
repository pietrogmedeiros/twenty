"""Precatório e Análise Jurídica à vista na página da Negociação. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Uso:  python -I twenty_local_quickview_negociacao.py plano|aplicar|desfazer

Na coluna da esquerda da Negociação (aba com a lista de campos), ACIMA dos campos:
  1. "Precatório"       -> cartão do precatório ligado (a seta abre os campos dele)
  2. "Análise Jurídica" -> cartão da análise ligada; a seta abre SÓ os campos de
                           CAMPOS_ANALISE, nessa ordem

Nada é copiado: o dado continua na Análise Jurídica e no Precatório (só exibição).
A lista de campos fica numa visão "Análise na Negociação" (tipo TABLE_WIDGET) da
Análise Jurídica, ligada ao bloco por configuration.viewId. Sem o código da branch
feat/precatur-cartao-campos o cartão abre TODOS os campos da análise (não quebra nada).

Para mudar a lista depois: edite CAMPOS_ANALISE e rode desfazer + aplicar.
Fora do local, gravar exige --sim (ver _ambiente.py).
"""
import json
import os
import sys
import urllib.error
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
REGISTRO = os.path.join(PASTA_BACKUP, "quickview_negociacao.json")

# Campos da Análise Jurídica que a seta mostra, na ordem (nome interno, largura em px).
# "name" fica como 1ª coluna para o modo tabela; no cartão ele é o título e não se repete.
CAMPOS_ANALISE = [
    ("name", 110),
    ("anoOrcamentario", 170),
    ("previsaoPagamentoAno", 160),
    ("calculoAtualizadoValor", 190),
    ("pendenciasProvidenciar", 220),
    ("honorariosContratuaisPercentual", 170),
    ("honorariosContratuaisValor", 220),
]
TITULO_PRECATORIO = "Precatório"
TITULO_ANALISE = "Análise Jurídica"
NOME_VISAO = "Análise na Negociação"


def gql(q, v=None, tolerar_erro=False):
    rq = urllib.request.Request(
        URL + "/metadata",
        data=json.dumps({"query": q, "variables": v or {}}).encode(),
        headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"},
    )
    try:
        d = json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        d = {"errors": [e.read().decode()[:500]]}
    if "errors" in d:
        if tolerar_erro:
            return None
        sys.exit("ERRO: " + json.dumps(d["errors"], ensure_ascii=False)[:800])
    return d["data"]


def metadados():
    d = gql("{ objects(paging:{first:200}){edges{node{id nameSingular fields(paging:{first:400}){edges{node{id name label type isActive}}}}}} }")
    obj = {}
    for e in d["objects"]["edges"]:
        n = e["node"]
        obj[n["nameSingular"]] = {"id": n["id"], "campos": {f["node"]["name"]: f["node"] for f in n["fields"]["edges"]}}
    return obj


def aba_dos_campos(obj_id):
    """Aba da página da Negociação que tem a lista de campos (FIELDS) = coluna da esquerda."""
    q = """query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE){ id tabs { id title widgets { id title type
      position { ... on PageLayoutWidgetVerticalListPosition { layoutMode index } } } } } }"""
    abas = [(pl["id"], t) for pl in gql(q, {"o": obj_id})["getPageLayouts"] for t in pl["tabs"]
            if any(w["type"] == "FIELDS" for w in t["widgets"])]
    if len(abas) != 1:
        sys.exit(f"RECUSADO: esperava 1 aba com a lista de campos na Negociação, achei {len(abas)}.")
    pl_id, aba = abas[0]
    aba["pageLayoutId"] = pl_id
    return aba


def indice(w):
    return (w["position"] or {}).get("index", 0)


def conferir():
    obj = metadados()
    for nome in ("negociacao", "analiseJuridica"):
        if nome not in obj:
            sys.exit(f"RECUSADO: objeto {nome} não existe neste ambiente.")
    neg, an = obj["negociacao"], obj["analiseJuridica"]
    faltam = [f"negociacao.{c}" for c in ("precatorio", "analisesJuridicas") if c not in neg["campos"]]
    faltam += [f"analiseJuridica.{c}" for c, _ in CAMPOS_ANALISE + [("negociacao", 0)] if c not in an["campos"]]
    if faltam:
        sys.exit("RECUSADO: campos que não existem neste ambiente: " + ", ".join(faltam))
    inativos = [c for c, _ in CAMPOS_ANALISE if not an["campos"][c]["isActive"]]
    if inativos:
        sys.exit("RECUSADO: campos desativados na Análise Jurídica: " + ", ".join(inativos))
    return obj, neg, an


def plano():
    obj, neg, an = conferir()
    aba = aba_dos_campos(neg["id"])
    print(f"Aba '{aba['title']}' da Negociação hoje:")
    for w in sorted(aba["widgets"], key=indice):
        print(f"   {indice(w)}  {w['type']}  {w['title']}")
    ja = [w["title"] for w in aba["widgets"] if w["type"] == "FIELD" and w["title"] in (TITULO_PRECATORIO, TITULO_ANALISE)]
    if ja:
        print("\nJÁ EXISTE nesta aba:", ja, "-> o aplicar vai recusar.")
    print("\nVai criar acima da lista de campos:")
    print(f"   1. {TITULO_PRECATORIO} (cartão) -> campo {neg['campos']['precatorio']['label']}")
    print(f"   2. {TITULO_ANALISE} (cartão; a seta abre só):")
    for c, _ in CAMPOS_ANALISE[1:]:
        print("        -", an["campos"][c]["label"])
    print(f"   + visão '{NOME_VISAO}' (TABLE_WIDGET) da Análise Jurídica com esses campos")
    return neg, an, aba


def aplicar():
    if os.path.exists(REGISTRO):
        sys.exit(f"RECUSADO: já aplicado (existe {REGISTRO}). Rode 'desfazer' antes.")
    neg, an, aba = plano()
    if any(w["type"] == "FIELD" and w["title"] in (TITULO_PRECATORIO, TITULO_ANALISE) for w in aba["widgets"]):
        sys.exit("RECUSADO: os blocos já existem nesta aba (criados sem este registro). Apague-os na tela antes.")
    reg = {"ambiente": AMBIENTE, "tab": aba["id"],
           "posicoes_originais": {w["id"]: w["position"] for w in aba["widgets"]}, "widgets": [], "views": []}

    def salvar():
        with open(REGISTRO, "w", encoding="utf-8") as f:
            json.dump(reg, f, ensure_ascii=False, indent=1)

    salvar()  # antes de gravar: se cair no meio, o desfazer limpa o que foi criado

    # 1) visão com os campos escolhidos, filtrada pela negociação aberta (serve também ao modo tabela)
    v = gql("mutation($i:CreateViewInput!){ createView(input:$i){ id } }",
            {"i": {"name": NOME_VISAO, "objectMetadataId": an["id"], "type": "TABLE_WIDGET",
                   "icon": "IconScale", "position": 0, "isCompact": False, "openRecordIn": "SIDE_PANEL",
                   "visibility": "WORKSPACE"}})["createView"]
    reg["views"].append(v["id"]); salvar()
    for pos, (c, largura) in enumerate(CAMPOS_ANALISE):
        gql("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
            {"i": {"viewId": v["id"], "fieldMetadataId": an["campos"][c]["id"], "position": pos,
                   "isVisible": True, "size": largura}})
    gql("mutation($i:CreateViewFilterInput!){ createViewFilter(input:$i){ id } }",
        {"i": {"viewId": v["id"], "fieldMetadataId": an["campos"]["negociacao"]["id"], "operand": "IS",
               "value": json.dumps({"selectedRecordIds": [], "isCurrentRecordSelected": True})}})

    # 2) os dois cartões no topo da coluna
    def widget(titulo, campo, idx, view_id=None):
        conf = {"configurationType": "FIELD", "fieldMetadataId": neg["campos"][campo]["id"], "fieldDisplayMode": "CARD"}
        if view_id:
            conf["viewId"] = view_id
        w = gql("mutation($i:CreatePageLayoutWidgetInput!){ createPageLayoutWidget(input:$i){ id } }",
                {"i": {"pageLayoutTabId": aba["id"], "title": titulo, "type": "FIELD", "objectMetadataId": neg["id"],
                       "gridPosition": {"row": 0, "column": 0, "rowSpan": 1, "columnSpan": 12},
                       "position": {"layoutMode": "VERTICAL_LIST", "index": idx}, "configuration": conf}})["createPageLayoutWidget"]
        reg["widgets"].append(w["id"]); salvar()

    widget(TITULO_PRECATORIO, "precatorio", 0)
    widget(TITULO_ANALISE, "analisesJuridicas", 1, v["id"])

    # 3) o que já existia desce duas posições, na mesma ordem
    for i, w in enumerate(sorted(aba["widgets"], key=indice)):
        gql("mutation($id:String!,$i:UpdatePageLayoutWidgetInput!){ updatePageLayoutWidget(id:$id,input:$i){ id } }",
            {"id": w["id"], "i": {"position": {"layoutMode": "VERTICAL_LIST", "index": 2 + i}}})
    print("\nAPLICADO. Registro para desfazer:", REGISTRO)


def desfazer():
    if not os.path.exists(REGISTRO):
        sys.exit("Nada a desfazer (sem registro).")
    with open(REGISTRO, encoding="utf-8") as f:
        reg = json.load(f)
    if reg.get("ambiente", AMBIENTE) != AMBIENTE:
        sys.exit(f"RECUSADO: o registro é de {reg['ambiente']}, não de {AMBIENTE}.")
    for wid in reg["widgets"]:
        if gql("mutation($id:String!){ destroyPageLayoutWidget(id:$id) }", {"id": wid}, tolerar_erro=True) is None:
            print("   (bloco já não existia)", wid)
    for vid in reg["views"]:
        if gql("mutation($id:String!){ destroyView(id:$id) }", {"id": vid}, tolerar_erro=True) is None:
            print("   (visão já não existia)", vid)
    for wid, pos in reg["posicoes_originais"].items():
        if pos and gql("mutation($id:String!,$i:UpdatePageLayoutWidgetInput!){ updatePageLayoutWidget(id:$id,input:$i){ id } }",
                       {"id": wid, "i": {"position": pos}}, tolerar_erro=True) is None:
            print("   (não consegui voltar a posição de)", wid)
    os.replace(REGISTRO, REGISTRO + ".desfeito")
    print("DESFEITO.")


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    acoes = {"plano": plano, "aplicar": aplicar, "desfazer": desfazer}
    if modo not in acoes:
        sys.exit("uso: plano | aplicar | desfazer")
    acoes[modo]()
