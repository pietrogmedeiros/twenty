"""Card do Pagamento ao cedente com os dados do negócio (pedido do Financeiro, 16/12/2026).

Etapas (rodar nesta ordem; cada uma tem desfazer):
  campos   cria na Negociação "Dívida do cedente" (digitada) e, no Pagamento, os campos espelhados do
           negócio (Nome completo, CPF/CNPJ, Telefone, Nº processo, Nº precatório, Cessionário, Previsão de
           pagamento, Valor atualizado, Dívida do cedente) + "Valor venda" (digitado, só no Pagamento).
           Renomeia no Pagamento: Valor -> "Valor cedente", Valor de aquisição -> "Valor desembolso",
           Dados bancários do cedente -> "Dados bancários" (os três passam a espelhar a negociação até o
           pagamento ser pago; depois congelam e a correção do Financeiro volta para a negociação).
  titulos  tira o "Pagamento ao cedente - " do título dos pagamentos que já existem.
  layout   seções do card do Pagamento na ordem do Financeiro; esconde Data prevista, Deságio efetivo,
           Impostos/retenções, Comprovante, Contrato particular assinado e Traslado - Escritura (os dados
           ficam guardados); na Negociação, "Dívida do cedente" entra em "Valores da proposta" depois de
           "Valor Desembolso" e "Informativo Cessão" sai da tela.
  carga    copia do negócio para os pagamentos ao cedente que já existem, pela mesma regra do código do
           espelho: pagamento PAGO/CONCILIADO não recebe Valor/Valor de aquisição/Dados bancários (congelados como
           registro do que foi pago; decisão do Victor, 16/12/2026). Rodar ANTES do deploy do módulo
           precatur-payment-mirror, logo depois da etapa campos (o código só liga o espelho quando todos
           os campos existem). Depois do deploy, rodar o plano de novo: deve dar 0.
           O "Valor desembolso" dos pagamentos já pagos NÃO é corrigido (decisão do Victor, 16/12/2026:
           em 13 dos 39 casos o desembolso do negócio é menor que o valor pago e não é confiável); quem
           acerta é o Financeiro, no pagamento, e o acerto volta sozinho para o negócio.
  layout   (ver acima) recusa se o card já tiver seções.

Uso:  python3 twenty_local_pagamento_card.py plano [--ambiente prd]
      python3 twenty_local_pagamento_card.py aplicar <etapa> [--ambiente prd --sim]
      python3 twenty_local_pagamento_card.py desfazer <etapa> [--ambiente prd --sim]
Registros: backups_twenty/<ambiente>/pagamento_card_<etapa>.json
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid
from decimal import Decimal

sys.stdout.reconfigure(encoding="utf-8")

import _ambiente  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = _ambiente.carregar()
ETAPAS = ["campos", "titulos", "carga", "layout"]

MOEDA = {"settings": {"format": "full", "decimals": 2},
         "defaultValue": {"amountMicros": None, "currencyCode": "'BRL'"}}
DESC_ESPELHO = "Vem da Negociação ({}) e é atualizado sozinho. Para corrigir, altere a negociação."

CAMPO_NEGOCIO = {"name": "dividaCedente", "label": "Dívida do cedente", "type": "CURRENCY", "icon": "IconReceipt",
                 "description": "Dívidas do cedente quitadas na compra (abatidas do desembolso). Digitado pelo comercial.",
                 **MOEDA}
# (campo do pagamento, tipo, rótulo, ícone, campo de origem na Negociação, rótulo da origem)
ESPELHOS_NOVOS = [
    ("cedenteNome", "TEXT", "Nome completo", "IconUser", "nomeCedente", "Nome do cedente"),
    ("cedenteCpfCnpj", "TEXT", "CPF/CNPJ", "IconId", "cpfCnpjCedente", "CPF/CNPJ do cedente"),
    ("cedenteTelefone", "TEXT", "Telefone", "IconPhone", "telefone", "Telefone"),
    ("numeroProcesso", "TEXT", "Nº processo", "IconGavel", "numeroProcesso", "Nº Processo"),
    ("numeroPrecatorio", "TEXT", "Nº precatório", "IconFileCertificate", "numeroPrecatorio", "Nº Precatório"),
    ("cessionario", "TEXT", "Cessionário", "IconBuilding", "cessionario", "Cessionário"),
    ("previsaoPagamento", "TEXT", "Previsão de pagamento", "IconCalendarDue", "analisePrevisaoPagamento",
     "Previsão de pagamento, que vem da Previsão Alfred da análise"),
    ("valorAtualizado", "CURRENCY", "Valor atualizado (pré-análise)", "IconCalculator", "analiseValorAtualizado",
     "Valor atualizado, que vem da pré-análise"),
    ("dividaCedente", "CURRENCY", "Dívida do cedente", "IconReceipt", "dividaCedente", "Dívida do cedente"),
]
CAMPOS_PAGAMENTO = [
    {"name": p, "type": t, "label": r, "icon": i, "description": DESC_ESPELHO.format(o), "isUIEditable": False,
     **(MOEDA if t == "CURRENCY" else {})}
    for p, t, r, i, _, o in ESPELHOS_NOVOS
] + [{"name": "valorVenda", "type": "CURRENCY", "label": "Valor venda", "icon": "IconCash",
      "description": "Valor de venda do crédito. Preenchido pelo Financeiro (só existe no Pagamento).", **MOEDA}]
# Campos que já existiam no Pagamento: rótulo e descrição novos (o nome interno não muda)
REGRA_PAGO = (" enquanto o pagamento não é pago. Depois de pago, o Financeiro corrige aqui e a correção volta "
              "sozinha para a negociação (lá fica travado).")
ROTULOS_PAGAMENTO = {
    "valor": ("Valor cedente", "Vem da Negociação (Valor Cedente)" + REGRA_PAGO + " No Recebimento do ente é digitado."),
    "valorAquisicao": ("Valor desembolso", "Vem da Negociação (Valor Desembolso)" + REGRA_PAGO
                       + " No Recebimento do ente é digitado."),
    "dadosBancariosCedente": ("Dados bancários", "Vem da Negociação (Dados Bancários)" + REGRA_PAGO),
    "dataEfetiva": (None, "Dia em que o pagamento foi feito. O Financeiro preenche."),
}
# Todos os espelhos (origem no negócio -> destino no pagamento), na ordem do código
ESPELHOS = [(o, p, t) for p, t, _, _, o, _ in ESPELHOS_NOVOS[:3]] + [
    ("dadosBancarios", "dadosBancariosCedente", "TEXT")] + [(o, p, t) for p, t, _, _, o, _ in ESPELHOS_NOVOS[3:8]] + [
    ("valorDesembolso", "valorAquisicao", "CURRENCY"), ("valorCedente", "valor", "CURRENCY"),
    ("dividaCedente", "dividaCedente", "CURRENCY")]

SECOES = [
    ("Cedente", ["cedenteNome", "cedenteCpfCnpj", "cedenteTelefone", "dadosBancariosCedente"]),
    ("Crédito", ["numeroProcesso", "numeroPrecatorio", "cessionario", "previsaoPagamento"]),
    ("Valores", ["valorAtualizado", "valorAquisicao", "valor", "dividaCedente", "valorVenda"]),
    ("Pagamento", ["status", "tipo", "dataEfetiva", "formaPagamento", "responsavelFinanceiro", "observacoes"]),
    ("Vínculos", ["negociacao", "precatorio", "posCompra"]),
]
ESCONDIDOS = ["dataPrevista", "desagioEfetivo", "impostosRetencoes", "comprovante", "contratoParticularAssinado",
              "trasladoEscritura"]
SECAO_OCULTA = "Sistema"
NEG_SECAO_VALORES, NEG_DEPOIS_DE, NEG_ESCONDER = "Valores da proposta", "valorDesembolso", "informativoCessao"
NEG_VISAO_CAMPOS = "Negociação Record Page Fields"
PREFIXO_TITULO = re.compile(r"^\s*Pagamento ao cedente\s*[-–—]\s*", re.IGNORECASE)
TIPO_CEDENTE = "PAGAMENTO_AO_CEDENTE"
STATUS_PAGOS = ("PAGO", "CONCILIADO")
CONGELADOS_SE_PAGO = ("valor", "valorAquisicao", "dadosBancariosCedente")


# ----------------------------------------------------------------------------- API
class ErroApi(Exception):
    def __init__(self, erros):
        super().__init__(json.dumps(erros, ensure_ascii=False)[:900])
        self.nao_encontrado = all(isinstance(e, dict) and (e.get("extensions") or {}).get("code") == "NOT_FOUND"
                                  for e in erros)


class ErroRede(Exception):
    """Sem resposta do servidor (timeout/rede): a gravação pode ou não ter acontecido."""


def _chamar(caminho, corpo):
    rq = urllib.request.Request(URL + caminho, data=json.dumps(corpo).encode(), method="POST",
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"],
                                         "Content-Type": "application/json", "User-Agent": "precatur-cliente/1.0"})
    for tentativa in range(6):
        try:
            d = json.load(urllib.request.urlopen(rq, timeout=120))
        except urllib.error.HTTPError as e:
            try:
                d = json.loads(e.read())
            except ValueError:
                d = {}
            if not isinstance(d, dict):
                d = {}
            d.setdefault("errors", [{"message": f"HTTP {e.code}",
                                     "extensions": {"subCode": "LIMIT_REACHED"} if e.code == 429 else {}}])
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise ErroRede(str(e)) from e
        limite = any((er.get("extensions") or {}).get("subCode") == "LIMIT_REACHED" for er in d.get("errors") or [])
        if limite and tentativa < 5:
            print("   (limite de chamadas do Twenty: esperando 65 s)")
            time.sleep(65)
            continue
        if d.get("errors"):
            raise ErroApi(d["errors"])
        return d["data"]


def meta(q, v=None):
    return _chamar("/metadata", {"query": q, "variables": v or {}})


def dados(q, v=None):
    return _chamar("/graphql", {"query": q, "variables": v or {}})


def objetos():
    d = meta("""{ objects(paging:{first:200}){edges{node{id nameSingular fields(paging:{first:500}){edges{node{
      id name label type isActive isUIEditable description settings }}}}}} }""")
    return {e["node"]["nameSingular"]: {"id": e["node"]["id"],
                                        "campos": {f["node"]["name"]: f["node"] for f in e["node"]["fields"]["edges"]}}
            for e in d["objects"]["edges"]}


def visoes(obj_id):
    return meta("query($o:String){ getViews(objectMetadataId:$o, viewTypes:[FIELDS_WIDGET]){ id name "
                "viewFields{ id fieldMetadataId position isVisible viewFieldGroupId } "
                "viewFieldGroups{ id name position isVisible } } }", {"o": obj_id})["getViews"]


def widget_de_campos(obj_id):
    q = """query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE){ tabs { title
      widgets { id type isActive configuration { __typename ... on FieldsConfiguration { viewId } } } } } }"""
    ws = [w for pl in meta(q, {"o": obj_id})["getPageLayouts"] for t in pl["tabs"] for w in t["widgets"]
          if w["type"] == "FIELDS" and w.get("isActive", True)]
    if len(ws) != 1:
        sys.exit(f"RECUSADO: esperava 1 bloco de campos na página, achei {len(ws)}.")
    return ws[0]


def todos(plural, tipo, campos, filtro=None):
    out, cur = [], None
    while True:
        d = dados("query($f:%sFilterInput,$a:String){ %s(filter:$f, first:200, after:$a){ pageInfo{hasNextPage endCursor}"
                  " edges{node{ %s }} } }" % (tipo, plural, campos), {"f": filtro, "a": cur})[plural]
        out += [e["node"] for e in d["edges"]]
        if not d["pageInfo"]["hasNextPage"]:
            return out
        cur = d["pageInfo"]["endCursor"]


def registro(etapa):
    return os.path.join(PASTA_BACKUP, f"pagamento_card_{etapa}.json")


def salvar(etapa, reg):
    with open(registro(etapa) + ".tmp", "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
    os.replace(registro(etapa) + ".tmp", registro(etapa))


def ler_registro(etapa):
    if not os.path.exists(registro(etapa)):
        sys.exit(f"Nada a desfazer: falta {registro(etapa)}.")
    reg = json.load(open(registro(etapa), encoding="utf-8"))
    if reg.get("ambiente") != AMBIENTE:
        sys.exit(f"RECUSADO: o registro é de {reg.get('ambiente')}, não de {AMBIENTE}.")
    return reg


def arquivar(etapa):
    os.replace(registro(etapa), registro(etapa) + time.strftime(".desfeito-%Y%m%d-%H%M%S"))


def atualizar_campo(fid, update):
    meta("mutation($i:UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": fid, "update": update}})


def criar_campo(obj_id, campo):
    c = dict(campo, objectMetadataId=obj_id, isNullable=True, isLabelSyncedWithName=False)
    try:
        return meta("mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }",
                    {"i": {"field": c}})["createOneField"]["id"]
    except ErroRede:
        # Sem resposta: se o campo nasceu, usa o id dele (senão o desfazer não o acharia)
        time.sleep(5)
        nome_obj = next(n for n, o in objetos().items() if o["id"] == obj_id)
        existente = objetos()[nome_obj]["campos"].get(campo["name"])
        if not existente:
            raise
        return existente["id"]


# ----------------------------------------------------------------------------- campos
def plano_campos(obj):
    neg, pag = obj["negociacao"]["campos"], obj["pagamento"]["campos"]
    print("\n== campos")
    for nome_obj, campos, defs in (("negociacao", neg, [CAMPO_NEGOCIO]), ("pagamento", pag, CAMPOS_PAGAMENTO)):
        for c in defs:
            f = campos.get(c["name"])
            if f and f["type"] != c["type"]:
                sys.exit(f"RECUSADO: {nome_obj}.{c['name']} já existe com tipo {f['type']}.")
            estado = "a criar" if not f else ("existe" if f["isActive"] else "existe DESATIVADO (reativa)")
            print(f"   {nome_obj}.{c['name']:22} {c['type']:9} {c['label']!r:34} {estado}")
    for p, _, _, _, o, _ in ESPELHOS_NOVOS:
        if o != "dividaCedente" and not (neg.get(o) or {}).get("isActive"):
            sys.exit(f"RECUSADO: negociacao.{o} (origem de pagamento.{p}) não existe/ativo.")
    for nome, (rotulo, desc) in ROTULOS_PAGAMENTO.items():
        f = pag[nome]
        print(f"   rótulo pagamento.{nome}: {f['label']!r} -> {(rotulo or f['label'])!r}")
    for nome in ("valor", "valorAquisicao"):
        s = pag[nome].get("settings") or {}
        if s.get("decimals") != 2:
            print(f"   AVISO: pagamento.{nome} sem 2 casas decimais ({s}); ajustar como os outros campos de moeda.")


def aplicar_campos(obj):
    plano_campos(obj)
    reg = ler_registro("campos") if os.path.exists(registro("campos")) else \
        {"ambiente": AMBIENTE, "criados": [], "reativados": [], "rotulos": {}}
    reg.setdefault("pendentes", [])
    for nome_obj, defs in (("negociacao", [CAMPO_NEGOCIO]), ("pagamento", CAMPOS_PAGAMENTO)):
        o = obj[nome_obj]
        for c in defs:
            f = o["campos"].get(c["name"])
            chave = f"{nome_obj}.{c['name']}"
            if f and chave in reg["pendentes"] and f["id"] not in reg["criados"]:
                reg["criados"].append(f["id"])  # nasceu numa rodada que caiu antes de registrar
                reg["pendentes"].remove(chave)
            elif not f:
                reg["pendentes"].append(chave)
                salvar("campos", reg)
                reg["criados"].append(criar_campo(o["id"], c))
                reg["pendentes"].remove(chave)
            elif not f["isActive"]:
                atualizar_campo(f["id"], {"isActive": True})
                reg["reativados"].append(f["id"])
            salvar("campos", reg)
    pag = obj["pagamento"]["campos"]
    for nome, (rotulo, desc) in ROTULOS_PAGAMENTO.items():
        f = pag[nome]
        reg["rotulos"].setdefault(nome, {"id": f["id"], "label": f["label"], "description": f["description"]})
        salvar("campos", reg)
        atualizar_campo(f["id"], {"label": rotulo or f["label"], "description": desc, "isLabelSyncedWithName": False})
    novo = objetos()["pagamento"]["campos"]
    for nome in ROTULOS_PAGAMENTO:
        if nome not in novo:
            sys.exit(f"ERRO GRAVE: pagamento.{nome} sumiu depois de trocar o rótulo. Desfaça já.")
    for c in CAMPOS_PAGAMENTO:
        if c.get("isUIEditable") is False and novo[c["name"]].get("isUIEditable") is not False:
            print(f"   AVISO: {c['name']} ficou editável na tela; a trava do servidor continua barrando a gravação.")
    print("APLICADO (campos).")


def desfazer_campos(obj):
    reg = ler_registro("campos")
    for antes in reg["rotulos"].values():
        atualizar_campo(antes["id"], {"label": antes["label"], "description": antes["description"],
                                      "isLabelSyncedWithName": False})
    # Campos criados ficam DESATIVADOS (não apagados): o que foi digitado continua guardado
    for fid in reg["criados"] + reg["reativados"]:
        try:
            atualizar_campo(fid, {"isActive": False})
        except ErroApi as e:
            if not e.nao_encontrado:
                raise
    arquivar("campos")
    print("DESFEITO (campos): campos novos desativados, rótulos de volta.")


# ----------------------------------------------------------------------------- titulos
def calcular_titulos():
    pags = todos("pagamentos", "Pagamento", "id name")
    return [(p, PREFIXO_TITULO.sub("", p["name"]).strip()) for p in pags
            if p.get("name") and PREFIXO_TITULO.match(p["name"]) and PREFIXO_TITULO.sub("", p["name"]).strip()]


def plano_titulos(obj):
    mud = calcular_titulos()
    print(f"\n== titulos: {len(mud)} pagamentos perdem o prefixo")
    for p, novo in mud[:5]:
        print(f"   {p['name'][:60]!r} -> {novo[:50]!r}")
    return mud


def aplicar_titulos(obj):
    mud = plano_titulos(obj)
    reg = ler_registro("titulos") if os.path.exists(registro("titulos")) else {"ambiente": AMBIENTE, "antes": {}, "depois": {}}
    for p, novo in mud:
        reg["antes"].setdefault(p["id"], p["name"])
        reg["depois"][p["id"]] = novo
    salvar("titulos", reg)  # nomes antigos guardados ANTES de gravar
    for p, novo in mud:
        dados("mutation($id:UUID!,$d:PagamentoUpdateInput!){ updatePagamento(id:$id, data:$d){ id } }",
              {"id": p["id"], "d": {"name": novo}})
        time.sleep(0.7)  # abaixo de 100 chamadas por minuto
    print(f"APLICADO (titulos): {len(mud)} pagamentos.")


def desfazer_titulos(obj):
    reg = ler_registro("titulos")
    atuais = {p["id"]: p["name"] for p in todos("pagamentos", "Pagamento", "id name")}
    voltaram, mantidos = 0, 0
    for pid, antigo in reg["antes"].items():
        if pid not in atuais:
            continue
        if atuais[pid] != reg["depois"].get(pid):
            mantidos += 1  # renomeado por alguém depois: fica como está
            continue
        dados("mutation($id:UUID!,$d:PagamentoUpdateInput!){ updatePagamento(id:$id, data:$d){ id } }",
              {"id": pid, "d": {"name": antigo}})
        voltaram += 1
        time.sleep(0.7)
    arquivar("titulos")
    print(f"DESFEITO (titulos): {voltaram} voltaram; {mantidos} renomeados depois ficaram como estão.")


# ----------------------------------------------------------------------------- layout
def estado_layout(obj):
    pag, neg = obj["pagamento"], obj["negociacao"]
    w = widget_de_campos(pag["id"])
    vs = {v["id"]: v for v in visoes(pag["id"])}
    vpag = vs.get((w.get("configuration") or {}).get("viewId"))
    if not vpag:
        sys.exit("RECUSADO: o bloco de campos do Pagamento não tem visão.")
    vneg = next((v for v in visoes(neg["id"]) if v["name"] == NEG_VISAO_CAMPOS), None)
    if not vneg:
        sys.exit(f"RECUSADO: a visão '{NEG_VISAO_CAMPOS}' da Negociação não existe.")
    return w, vpag, vneg


def plano_layout(obj):
    pag = obj["pagamento"]["campos"]
    faltam = [c for _, cs in SECOES for c in cs if c not in pag or not pag[c]["isActive"]]
    neg = obj["negociacao"]["campos"]
    faltam += [f"negociacao.{c}" for c in (NEG_DEPOIS_DE, NEG_ESCONDER, CAMPO_NEGOCIO["name"]) if c not in neg]
    print("\n== layout: card do Pagamento")
    if faltam:
        print(f"   (a etapa campos ainda não rodou: faltam {faltam})")
        return None
    w, vpag, vneg = estado_layout(obj)
    if vpag["viewFieldGroups"]:
        print(f"   JÁ TEM SEÇÕES: {[g['name'] for g in vpag['viewFieldGroups']]} (aplicar recusa; rode o desfazer antes)")
    for nome, cs in SECOES:
        print(f"   [{nome}] " + ", ".join(pag[c]["label"] for c in cs))
    usados = {pag[c]["id"] for _, cs in SECOES for c in cs}
    por_id = {f["id"]: f for f in pag.values()}
    ocultos = [por_id.get(x["fieldMetadataId"], {}).get("label", x["fieldMetadataId"])
               for x in sorted(vpag["viewFields"], key=lambda x: x["position"]) if x["fieldMetadataId"] not in usados]
    print(f"   [{SECAO_OCULTA}, escondida] " + ", ".join(ocultos))
    inesperados = [c for c in ocultos if c not in {pag[n]["label"] for n in ESCONDIDOS}
                   and c not in ("Creation date", "Created by", "Last update", "Updated by")]
    if inesperados:
        print(f"   ATENÇÃO: também vão para a seção escondida: {inesperados}")
    neg = obj["negociacao"]["campos"]
    if CAMPO_NEGOCIO["name"] in neg:
        print(f"   Negociação: '{CAMPO_NEGOCIO['label']}' em '{NEG_SECAO_VALORES}' depois de "
              f"'{neg[NEG_DEPOIS_DE]['label']}'; '{neg[NEG_ESCONDER]['label']}' sai da tela")
    return w, vpag, vneg


def aplicar_layout(obj):
    if os.path.exists(registro("layout")):
        sys.exit(f"RECUSADO: já existe {registro('layout')} (rode o desfazer antes).")
    r = plano_layout(obj)
    if r is None:
        sys.exit("RECUSADO: rode a etapa campos antes.")
    w, vpag, vneg = r
    if vpag["viewFieldGroups"]:
        sys.exit("RECUSADO: o card do Pagamento já tem seções; o desfazer deste script só volta para a lista sem seções.")
    pag, neg = obj["pagamento"]["campos"], obj["negociacao"]["campos"]
    por_campo = {x["fieldMetadataId"]: x for x in vpag["viewFields"]}
    reg = {"ambiente": AMBIENTE, "widget": w["id"],
           "pagamento_antes": {"grupos": vpag["viewFieldGroups"], "campos": vpag["viewFields"]},
           "negocio_antes": {}}
    salvar("layout", reg)
    usados, grupos = set(), []
    for pos, (nome, cs) in enumerate(SECOES):
        campos = []
        for i, c in enumerate(cs):
            fid = pag[c]["id"]
            usados.add(fid)
            campos.append({"viewFieldId": por_campo[fid]["id"], "fieldMetadataId": fid, "isVisible": True, "position": i}
                          if fid in por_campo else {"fieldMetadataId": fid, "isVisible": True, "position": i})
        grupos.append({"id": str(uuid.uuid4()), "name": nome, "position": pos, "isVisible": True, "fields": campos})
    resto = [x for x in sorted(vpag["viewFields"], key=lambda x: x["position"]) if x["fieldMetadataId"] not in usados]
    grupos.append({"id": str(uuid.uuid4()), "name": SECAO_OCULTA, "position": len(SECOES), "isVisible": False,
                   "fields": [{"viewFieldId": x["id"], "fieldMetadataId": x["fieldMetadataId"], "isVisible": False,
                               "position": i} for i, x in enumerate(resto)]})
    meta("mutation($i:UpsertFieldsWidgetInput!){ upsertFieldsWidget(input:$i){ id } }",
         {"i": {"widgetId": w["id"], "groups": grupos}})
    reg["passo"] = 1
    salvar("layout", reg)

    # Negociação: Dívida do cedente depois do Valor Desembolso; Informativo Cessão fora da tela
    vf = {x["fieldMetadataId"]: x for x in vneg["viewFields"]}
    secao = next((g for g in vneg["viewFieldGroups"] if g["name"] == NEG_SECAO_VALORES), None)
    ref = vf.get(neg[NEG_DEPOIS_DE]["id"])
    divida = vf.get(neg[CAMPO_NEGOCIO["name"]]["id"])
    if secao and ref:
        irmaos = sorted([x for x in vneg["viewFields"] if x["viewFieldGroupId"] == secao["id"]], key=lambda x: x["position"])
        seguinte = next((x["position"] for x in irmaos if x["position"] > ref["position"]), ref["position"] + 2)
        upd = {"isVisible": True, "position": (ref["position"] + seguinte) / 2, "viewFieldGroupId": secao["id"]}
        if divida:
            reg["negocio_antes"]["divida"] = {"id": divida["id"], **{k: divida[k] for k in ("isVisible", "position", "viewFieldGroupId")}}
            meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }", {"i": {"id": divida["id"], "update": upd}})
        else:
            novo = meta("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
                        {"i": {"viewId": vneg["id"], "fieldMetadataId": neg[CAMPO_NEGOCIO["name"]]["id"], **upd}})
            reg["negocio_antes"]["divida_criada"] = novo["createViewField"]["id"]
        salvar("layout", reg)
    else:
        print(f"   AVISO: seção '{NEG_SECAO_VALORES}' ou '{NEG_DEPOIS_DE}' não achada; Dívida do cedente fica onde o Twenty pôs.")
    info = vf.get(neg[NEG_ESCONDER]["id"])
    if info and info["isVisible"]:
        reg["negocio_antes"]["informativo"] = {"id": info["id"], "isVisible": True}
        salvar("layout", reg)
        meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
             {"i": {"id": info["id"], "update": {"isVisible": False}}})
    reg["passo"] = 2
    salvar("layout", reg)
    print("APLICADO (layout).")


def desfazer_layout(obj):
    reg = ler_registro("layout")
    antes = reg["pagamento_antes"]
    if antes["grupos"]:
        sys.exit("RECUSADO: o card tinha seções antes; este desfazer só sabe voltar para a lista sem seções.")
    # Lista sem seções, como era (campos criados depois entram escondidos no fim)
    w, vpag, _ = estado_layout(obj)
    conhecidos = {x["fieldMetadataId"] for x in antes["campos"]}
    extras = [x for x in vpag["viewFields"] if x["fieldMetadataId"] not in conhecidos]
    campos = [{"viewFieldId": x["id"], "fieldMetadataId": x["fieldMetadataId"], "isVisible": x["isVisible"],
               "position": x["position"]} for x in antes["campos"]]
    campos += [{"viewFieldId": x["id"], "fieldMetadataId": x["fieldMetadataId"], "isVisible": False,
                "position": 1000 + i} for i, x in enumerate(extras)]
    meta("mutation($i:UpsertFieldsWidgetInput!){ upsertFieldsWidget(input:$i){ id } }",
         {"i": {"widgetId": reg["widget"], "fields": campos}})
    na = reg["negocio_antes"]
    if na.get("informativo"):
        meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
             {"i": {"id": na["informativo"]["id"], "update": {"isVisible": True}}})
    if na.get("divida_criada"):
        try:
            meta("mutation($i:DestroyViewFieldInput!){ destroyViewField(input:$i){ id } }",
                 {"i": {"id": na["divida_criada"]}})
        except ErroApi as e:
            if not e.nao_encontrado:
                raise
    if na.get("divida"):
        d = na["divida"]
        meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
             {"i": {"id": d["id"], "update": {k: d[k] for k in ("isVisible", "position", "viewFieldGroupId")}}})
    arquivar("layout")
    print("DESFEITO (layout).")


# ----------------------------------------------------------------------------- carga
def micros(v):
    """amountMicros como o servidor lê (Number): texto, inteiro ou decimal; vazio = None."""
    if v in (None, ""):
        return None
    try:
        return int(Decimal(str(v)))
    except ArithmeticError:
        return None


def valor_espelho(tipo, v):
    if tipo == "CURRENCY":
        v = v or {}
        return {"amountMicros": micros(v.get("amountMicros")), "currencyCode": v.get("currencyCode") or "BRL"}
    return None if v in (None, "") else str(v)


def comparavel(tipo, v):
    """Mesma comparação do servidor (toComparable): moeda sem valor = vazio; com valor, valor + moeda."""
    v = valor_espelho(tipo, v)
    if tipo == "CURRENCY":
        return None if v["amountMicros"] is None else (v["amountMicros"], v["currencyCode"])
    return v


def sub(tipo):
    return "{ amountMicros currencyCode }" if tipo == "CURRENCY" else ""


def pago(p):
    return p.get("status") in STATUS_PAGOS


def calcular_carga():
    negs = {n["id"]: n for n in todos("negociacoes", "Negociacao",
                                      "id name " + " ".join(f"{o} {sub(t)}" for o, _, t in ESPELHOS))}
    pags = todos("pagamentos", "Pagamento",
                 "id name tipo status negociacaoId " + " ".join(f"{p} {sub(t)}" for _, p, t in ESPELHOS))
    mud = []
    for p in pags:
        if not p.get("negociacaoId") or p.get("tipo") not in (None, "", TIPO_CEDENTE):
            continue
        n = negs.get(p["negociacaoId"])
        if not n:
            continue
        upd = {}
        for o, d, t in ESPELHOS:
            if pago(p) and d in CONGELADOS_SE_PAGO:
                continue  # congelado: o pago é registro do que foi pago
            if comparavel(t, n.get(o)) != comparavel(t, p.get(d)):
                upd[d] = valor_espelho(t, n.get(o))
        if upd:
            mud.append((p, upd))
    return pags, mud


def plano_carga(obj):
    print("\n== carga: negócio -> pagamentos ao cedente")
    faltam = [c["name"] for c in CAMPOS_PAGAMENTO if c["name"] not in obj["pagamento"]["campos"]]
    if faltam or CAMPO_NEGOCIO["name"] not in obj["negociacao"]["campos"]:
        print("   (a etapa campos ainda não rodou)")
        return None
    pags, mud = calcular_carga()
    pagos = sum(1 for p in pags if pago(p))
    print(f"   {len(pags)} pagamentos ({pagos} pagos: valores e dados bancários congelados); {len(mud)} a atualizar")
    tipos = {d: t for _, d, t in ESPELHOS}
    for campo in CONGELADOS_SE_PAGO:
        t = tipos[campo]
        hoje = lambda p: comparavel(t, p.get(campo))
        vai = lambda u: comparavel(t, u[campo])
        mexe = [(p, u) for p, u in mud if campo in u]
        apagar = [(p, u) for p, u in mexe if vai(u) is None and hoje(p) is not None]
        trocar = [(p, u) for p, u in mexe if vai(u) is not None and hoje(p) is not None]
        print(f"   {campo}: {len(mexe) - len(apagar) - len(trocar)} preenchidos, {len(trocar)} trocados, "
              f"{len(apagar)} com valor ficariam vazios")
        for p, u in apagar + trocar:
            print(f"      {p['name'][:50]!r}: {str(hoje(p))[:40]} -> {str(vai(u))[:40]}")
    sem = [p for p in pags if pago(p) and p.get("negociacaoId")]
    print(f"   (Valor desembolso e Dados bancários dos {len(sem)} pagos ficam como estão; acerto pelo Financeiro, no pagamento)")
    return mud


def aplicar_carga(obj):
    mud = plano_carga(obj)
    if mud is None:
        sys.exit("RECUSADO: rode a etapa campos antes.")
    reg = ler_registro("carga") if os.path.exists(registro("carga")) else {"ambiente": AMBIENTE, "antes": {}, "depois": {}}
    for p, upd in mud:
        antes = reg["antes"].setdefault(p["id"], {})
        for c in upd:
            antes.setdefault(c, p.get(c))  # campo a campo: a 2ª rodada guarda o que a 1ª não tocou
        reg["depois"].setdefault(p["id"], {}).update(upd)
    salvar("carga", reg)  # valores anteriores guardados ANTES de gravar
    for p, upd in mud:
        dados("mutation($id:UUID!,$d:PagamentoUpdateInput!){ updatePagamento(id:$id, data:$d){ id } }",
              {"id": p["id"], "d": upd})
        time.sleep(0.7)  # abaixo de 100 chamadas por minuto
    print(f"APLICADO (carga): {len(mud)} pagamentos.")


def desfazer_carga(obj):
    reg = ler_registro("carga")
    print("   (depois do deploy, o texto espelhado volta a ser recopiado na próxima mudança do negócio; "
          "os valores dos pagos ficam como voltarem)")
    tipos = {d: t for _, d, t in ESPELHOS}
    atuais = {p["id"]: p for p in todos("pagamentos", "Pagamento",
                                        "id status " + " ".join(f"{p} {sub(t)}" for _, p, t in ESPELHOS))}
    voltaram, mantidos, pagos = 0, 0, 0
    for pid, antes in reg["antes"].items():
        atual = atuais.get(pid)
        if not atual:
            continue
        data = {}
        for c, v in antes.items():
            if pago(atual) and c in CONGELADOS_SE_PAGO:
                pagos += 1  # pago depois da carga: é o registro do pagamento (e voltaria para o negócio)
                continue
            if comparavel(tipos[c], atual.get(c)) != comparavel(tipos[c], reg["depois"][pid][c]):
                mantidos += 1  # mudou depois da carga: fica como está
                continue
            data[c] = valor_espelho(tipos[c], v)
        if data:
            dados("mutation($id:UUID!,$d:PagamentoUpdateInput!){ updatePagamento(id:$id, data:$d){ id } }",
                  {"id": pid, "d": data})
            voltaram += 1
            time.sleep(0.7)
    arquivar("carga")
    print(f"DESFEITO (carga): {voltaram} pagamentos voltaram; {mantidos} valores mudados depois ficaram; "
          f"{pagos} valores de pagamentos pagos depois da carga ficaram.")


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    obj = objetos()
    for nome in ("negociacao", "pagamento"):
        if nome not in obj:
            sys.exit(f"RECUSADO: objeto {nome} não existe neste ambiente.")
    if modo == "plano":
        plano_campos(obj)
        plano_titulos(obj)
        plano_layout(obj)
        plano_carga(obj)
        return
    if modo not in ("aplicar", "desfazer") or len(sys.argv) < 3 or sys.argv[2] not in ETAPAS:
        sys.exit("uso: plano | aplicar <etapa> | desfazer <etapa>   (etapas: " + ", ".join(ETAPAS) + ")")
    etapa = sys.argv[2]
    if modo == "desfazer":
        posteriores = [e for e in ETAPAS[ETAPAS.index(etapa) + 1:] if os.path.exists(registro(e))]
        if etapa == "campos" and posteriores:
            sys.exit(f"RECUSADO: desfaça antes as etapas posteriores: {list(reversed(posteriores))}.")
    globals()[f"{modo}_{etapa}"](obj)


if __name__ == "__main__":
    main()
