"""Precatório e Análise Jurídica à vista na página da Negociação. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Uso:  python -I twenty_local_quickview_negociacao.py plano|aplicar|desfazer [forcar]

Na coluna da esquerda da Negociação (aba com a lista de campos), ACIMA dos campos:
  1. "Precatório"       -> cartão do precatório ligado (a seta abre os campos dele)
  2. "Análise Jurídica" -> cartão da análise ligada; a seta abre SÓ os campos de
                           CAMPOS_ANALISE, nessa ordem

Nada é copiado: o dado continua na Análise Jurídica e no Precatório (só exibição).
A lista de campos fica numa visão "Análise na Negociação" (tipo FIELDS_WIDGET, não
aparece no seletor de visões) da Análise Jurídica, ligada ao bloco por
configuration.viewId. Sem o código da branch feat/precatur-cartao-campos o cartão
abre TODOS os campos da análise (não quebra nada).

Para mudar a lista depois: edite CAMPOS_ANALISE e rode desfazer + aplicar.
O desfazer recusa se o layout mudou na tela depois do aplicar; "forcar" desfaz assim mesmo.
Fora do local, gravar exige --sim (ver _ambiente.py).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
REGISTRO = os.path.join(PASTA_BACKUP, "quickview_negociacao.json")

# Campos da Análise Jurídica que a seta mostra, na ordem (nomes internos).
# Campos de relação não aparecem no cartão expandido (o Twenty esconde relações ali).
CAMPOS_ANALISE = [
    "anoOrcamentario",
    "previsaoPagamentoAno",
    "calculoAtualizadoValor",
    "pendenciasProvidenciar",
    "honorariosContratuaisPercentual",
    "honorariosContratuaisValor",
]
TITULO_PRECATORIO = "Precatório"
TITULO_ANALISE = "Análise Jurídica"
NOME_VISAO = "Análise na Negociação"
# relação da Negociação -> (objeto do outro lado, campo inverso)
RELACOES = {"precatorio": ("precatorio", None), "analisesJuridicas": ("analiseJuridica", "negociacao")}


class ErroApi(Exception):
    def __init__(self, erros):
        super().__init__(json.dumps(erros, ensure_ascii=False)[:800])
        self.nao_encontrado = all(
            isinstance(e, dict) and (e.get("extensions") or {}).get("code") == "NOT_FOUND" for e in erros)


def gql(q, v=None):
    """Erro de GraphQL ou HTTP vira ErroApi. Timeout/rede sobe como está (não dá para
    saber se gravou): por isso a visão tem id gerado aqui e os blocos são achados pelo título."""
    rq = urllib.request.Request(
        URL + "/metadata",
        data=json.dumps({"query": q, "variables": v or {}}).encode(),
        headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"},
    )
    try:
        d = json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read())
        except ValueError:
            d = {}
        d.setdefault("errors", [{"message": f"HTTP {e.code}"}])
    if d.get("errors"):
        raise ErroApi(d["errors"])
    return d["data"]


def metadados():
    d = gql("""{ objects(paging:{first:200}){edges{node{id nameSingular fields(paging:{first:400}){edges{node{
      id name label type isActive relation { targetObjectMetadata { nameSingular } targetFieldMetadata { name } } }}}}}} }""")
    obj = {}
    for e in d["objects"]["edges"]:
        n = e["node"]
        obj[n["nameSingular"]] = {"id": n["id"], "campos": {f["node"]["name"]: f["node"] for f in n["fields"]["edges"]}}
    return obj


def aba_dos_campos(obj_id):
    """Aba da página da Negociação que tem a lista de campos (FIELDS) = coluna da esquerda."""
    q = """query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE){ id tabs { id title layoutMode
      widgets { id title type isActive configuration { ... on FieldConfiguration { fieldMetadataId viewId } }
      position { __typename ... on PageLayoutWidgetVerticalListPosition { layoutMode index } } } } } }"""
    abas = []
    for pl in gql(q, {"o": obj_id})["getPageLayouts"]:
        for t in pl["tabs"]:
            t["widgets"] = [w for w in t["widgets"] if w.get("isActive", True)]
            if any(w["type"] == "FIELDS" for w in t["widgets"]):
                t["pageLayoutId"] = pl["id"]
                abas.append(t)
    if len(abas) != 1:
        sys.exit(f"RECUSADO: esperava 1 aba com a lista de campos na Negociação, achei {len(abas)}.")
    aba = abas[0]
    if aba.get("layoutMode") != "VERTICAL_LIST" or any(
            (w["position"] or {}).get("__typename") != "PageLayoutWidgetVerticalListPosition" for w in aba["widgets"]):
        sys.exit(f"RECUSADO: a aba '{aba['title']}' não é uma lista vertical (layoutMode={aba.get('layoutMode')}).")
    return aba


def indice(w):
    return (w["position"] or {}).get("index", 0)


def nossos_blocos(aba, neg):
    """Blocos deste script na aba: tipo FIELD, título e campo nossos (achados mesmo sem o registro)."""
    alvo = {TITULO_PRECATORIO: neg["campos"]["precatorio"]["id"], TITULO_ANALISE: neg["campos"]["analisesJuridicas"]["id"]}
    return [w for w in aba["widgets"] if w["type"] == "FIELD" and w["title"] in alvo
            and (w.get("configuration") or {}).get("fieldMetadataId") == alvo[w["title"]]]


def nossas_visoes(an):
    # FIELDS_WIDGET = a deste script; TABLE_WIDGET = a de uma versão anterior dele
    vs = gql("query($o:String){ getViews(objectMetadataId:$o, viewTypes:[FIELDS_WIDGET, TABLE_WIDGET]){ id name type } }",
             {"o": an["id"]})["getViews"]
    return [v for v in vs if v["name"] == NOME_VISAO]


def conferir():
    gql("{ objects(paging:{first:1}){edges{node{id}}} }")  # chave válida? (falha aqui, antes de gravar)
    obj = metadados()
    for nome in ("negociacao", "analiseJuridica", "precatorio"):
        if nome not in obj:
            sys.exit(f"RECUSADO: objeto {nome} não existe neste ambiente.")
    neg, an = obj["negociacao"], obj["analiseJuridica"]
    problemas = []
    for campo, (destino, inverso) in RELACOES.items():
        f = neg["campos"].get(campo)
        rel = (f or {}).get("relation") or {}
        if not f or f["type"] != "RELATION" or not f["isActive"] \
                or (rel.get("targetObjectMetadata") or {}).get("nameSingular") != destino \
                or (inverso and (rel.get("targetFieldMetadata") or {}).get("name") != inverso):
            problemas.append(f"negociacao.{campo} não é a relação ativa com {destino}")
    for c in CAMPOS_ANALISE:
        f = an["campos"].get(c)
        if not f:
            problemas.append(f"analiseJuridica.{c} não existe")
        elif not f["isActive"]:
            problemas.append(f"analiseJuridica.{c} está desativado")
        elif f["type"] in ("RELATION", "MORPH_RELATION"):
            problemas.append(f"analiseJuridica.{c} é relação (não aparece no cartão)")
    if problemas:
        sys.exit("RECUSADO:\n   " + "\n   ".join(problemas))
    return neg, an


def plano():
    neg, an = conferir()
    aba = aba_dos_campos(neg["id"])
    print(f"Aba '{aba['title']}' da Negociação hoje:")
    for w in sorted(aba["widgets"], key=indice):
        print(f"   {indice(w)}  {w['type']}  {w['title']}")
    ja_blocos, ja_visoes = nossos_blocos(aba, neg), nossas_visoes(an)
    if os.path.exists(REGISTRO) or ja_blocos or ja_visoes:
        print(f"\nJÁ APLICADO (registro: {os.path.exists(REGISTRO)}, blocos: {len(ja_blocos)}, "
              f"visões '{NOME_VISAO}': {len(ja_visoes)}) -> o aplicar vai recusar; rode 'desfazer' antes.")
    print("\nVai criar acima da lista de campos:")
    print(f"   1. {TITULO_PRECATORIO} (cartão) -> campo {neg['campos']['precatorio']['label']}")
    print(f"   2. {TITULO_ANALISE} (cartão; a seta abre só):")
    for c in CAMPOS_ANALISE:
        print("        -", an["campos"][c]["label"])
    print(f"   + visão '{NOME_VISAO}' (FIELDS_WIDGET) da Análise Jurídica com esses campos")
    return neg, an, aba


def salvar(reg):
    tmp = REGISTRO + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
    os.replace(tmp, REGISTRO)


def aplicar():
    if os.path.exists(REGISTRO):
        sys.exit(f"RECUSADO: já aplicado (existe {REGISTRO}). Rode 'desfazer' antes.")
    neg, an, aba = plano()
    if nossos_blocos(aba, neg) or nossas_visoes(an):
        sys.exit(f"RECUSADO: já existem blocos ou a visão '{NOME_VISAO}' (sem registro). Rode 'desfazer forcar'.")
    view_id = str(uuid.uuid4())
    reg = {"ambiente": AMBIENTE, "tab": aba["id"], "posicoes_originais": {w["id"]: w["position"] for w in aba["widgets"]},
           "widgets": [], "views": [view_id]}
    salvar(reg)  # antes de gravar: se cair no meio, o desfazer acha o que foi criado
    try:
        # 1) visão com os campos escolhidos (id gerado aqui: se a resposta se perder, o desfazer acha)
        gql("mutation($i:CreateViewInput!){ createView(input:$i){ id } }",
            {"i": {"id": view_id, "name": NOME_VISAO, "objectMetadataId": an["id"], "type": "FIELDS_WIDGET",
                   "icon": "IconScale", "visibility": "WORKSPACE"}})
        for pos, c in enumerate(CAMPOS_ANALISE):
            gql("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
                {"i": {"viewId": view_id, "fieldMetadataId": an["campos"][c]["id"], "position": pos, "isVisible": True}})

        # 2) o que já existia desce duas posições, na mesma ordem (antes dos blocos: sem índice repetido)
        for i, w in enumerate(sorted(aba["widgets"], key=indice)):
            gql("mutation($id:String!,$i:UpdatePageLayoutWidgetInput!){ updatePageLayoutWidget(id:$id,input:$i){ id } }",
                {"id": w["id"], "i": {"position": {"layoutMode": "VERTICAL_LIST", "index": 2 + i}}})

        # 3) os dois cartões no topo da coluna
        for idx, (titulo, campo, vid) in enumerate([(TITULO_PRECATORIO, "precatorio", None),
                                                     (TITULO_ANALISE, "analisesJuridicas", view_id)]):
            conf = {"configurationType": "FIELD", "fieldMetadataId": neg["campos"][campo]["id"], "fieldDisplayMode": "CARD"}
            if vid:
                conf["viewId"] = vid
            w = gql("mutation($i:CreatePageLayoutWidgetInput!){ createPageLayoutWidget(input:$i){ id } }",
                    {"i": {"pageLayoutTabId": aba["id"], "title": titulo, "type": "FIELD", "objectMetadataId": neg["id"],
                           "gridPosition": {"row": 0, "column": 0, "rowSpan": 1, "columnSpan": 12},
                           "position": {"layoutMode": "VERTICAL_LIST", "index": idx}, "configuration": conf}})
            reg["widgets"].append(w["createPageLayoutWidget"]["id"])
            salvar(reg)
    except BaseException:
        print(f"\nFALHOU NO MEIO. O que foi criado está em {REGISTRO}: rode 'desfazer' para voltar.", file=sys.stderr)
        raise
    print("\nAPLICADO. Registro para desfazer:", REGISTRO)


def desfazer():
    forcar = len(sys.argv) > 2 and sys.argv[2] == "forcar"
    reg = {"widgets": [], "views": [], "posicoes_originais": {}}
    if os.path.exists(REGISTRO):
        with open(REGISTRO, encoding="utf-8") as f:
            reg = json.load(f)
        if reg.get("ambiente", AMBIENTE) != AMBIENTE:
            sys.exit(f"RECUSADO: o registro é de {reg['ambiente']}, não de {AMBIENTE}.")
    elif not forcar:
        sys.exit("Nada a desfazer (sem registro). Para limpar blocos/visão criados sem registro: 'desfazer forcar'.")
    neg, an = conferir()
    aba = aba_dos_campos(neg["id"])

    blocos = {w["id"] for w in nossos_blocos(aba, neg)} | set(reg["widgets"])
    visoes = {v["id"] for v in nossas_visoes(an)} | set(reg["views"])
    novos = [w["title"] for w in aba["widgets"] if w["id"] not in blocos and w["id"] not in reg["posicoes_originais"]]
    trocada = [w["title"] for w in aba["widgets"] if w["id"] in blocos
               and (w.get("configuration") or {}).get("viewId") not in (None, *visoes)]
    if (novos or trocada) and not forcar:
        sys.exit(f"RECUSADO: o layout mudou na tela depois do aplicar (blocos novos: {novos}; "
                 f"cartão com outra visão: {trocada}). Confira e rode 'desfazer forcar'.")

    falhas = []

    def tentar(rotulo, q, v):
        try:
            gql(q, v)
        except ErroApi as e:
            if e.nao_encontrado:
                print(f"   ({rotulo} já não existia)")
            else:
                falhas.append(f"{rotulo}: {e}")

    for wid in blocos:
        tentar(f"bloco {wid}", "mutation($id:String!){ destroyPageLayoutWidget(id:$id) }", {"id": wid})
    for vid in visoes:
        tentar(f"visão {vid}", "mutation($id:String!){ destroyView(id:$id) }", {"id": vid})
    for wid, pos in reg["posicoes_originais"].items():
        if pos and pos.get("__typename", "PageLayoutWidgetVerticalListPosition") == "PageLayoutWidgetVerticalListPosition":
            tentar(f"posição de {wid}",
                   "mutation($id:String!,$i:UpdatePageLayoutWidgetInput!){ updatePageLayoutWidget(id:$id,input:$i){ id } }",
                   {"id": wid, "i": {"position": {"layoutMode": "VERTICAL_LIST", "index": pos["index"]}}})
    if falhas:
        sys.exit("NÃO TERMINOU (registro mantido; rode 'desfazer' de novo):\n   " + "\n   ".join(falhas))
    if os.path.exists(REGISTRO):
        os.replace(REGISTRO, REGISTRO + time.strftime(".desfeito-%Y%m%d-%H%M%S"))
    print("DESFEITO.")


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    acoes = {"plano": plano, "aplicar": aplicar, "desfazer": desfazer}
    if modo not in acoes:
        sys.exit("uso: plano | aplicar | desfazer [forcar]")
    acoes[modo]()
