"""Resumo da Negociação (pedido do comercial). Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Uso:  python3 twenty_local_resumo_negociacao.py plano
      python3 twenty_local_resumo_negociacao.py aplicar <etapa> [--sim]
      python3 twenty_local_resumo_negociacao.py desfazer <etapa> [--sim]

Etapas, NESTA ordem (o desfazer vai na ordem inversa):
  texto   Análise Jurídica: "Ano orçamentário" e "Previsão Alfred" passam de número para TEXTO
          (o advogado escreve "Direito creditório" quando ainda não há ano). O Twenty não troca o
          tipo de um campo: o antigo é renomeado (<nome>Numero), um campo de texto nasce com o
          mesmo nome interno, os valores são copiados, as visões passam a mostrar o novo e o antigo
          é desativado (os dados continuam lá).
  campos  Negociação: Contato com, Precatório / RPV, UF, Proposta máxima; 6 campos ESPELHADOS da
          análise (só leitura, o servidor recopia); rótulos "Etapa do funil" e "Tipo de crédito".
  carga   Preenche o espelho nos negócios que já existem (análise mais recente de cada um) e a UF
          pelo número CNJ, só onde a UF está vazia e o tribunal define uma UF só.
  layout  Página da Negociação: tira os cartões Precatório/Análise Jurídica; bloco "Resumo" (3 seções)
          no topo, Notas logo abaixo, e o bloco de campos com as outras seções recolhidas.
  regras  Regras de etapa da Negociação: Pré-análise finalizada (obrigatórios + avisos) e
          Proposta Enviada (os "ideais" + avisos). Itens "aviso:<campo>" só sinalizam (ponto âmbar).

carga, layout e regras precisam do código do Resumo no servidor (detectado pela opção
"collapseGroupsByDefault" do bloco de campos); --sem-codigo pula a conferência.
Fora do local, gravar exige --sim. Cada etapa guarda o que mudou em backups_twenty[/<ambiente>]/
resumo_<etapa>.json; o desfazer usa esse registro.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
SEM_CODIGO = "--sem-codigo" in sys.argv
if SEM_CODIGO:
    sys.argv.remove("--sem-codigo")
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
ETAPAS = ["texto", "campos", "carga", "layout", "regras"]

# ----------------------------------------------------------------------------- definição
TEXTO_ANALISE = [  # (nome, rótulo) dos campos da análise que viram texto
    ("anoOrcamentario", "Ano orçamentário"),
    ("previsaoPagamentoAno", "Previsão Alfred"),
]
DESC_TEXTO = "Ano (ex.: 2027) ou texto, como \"Direito creditório\" quando ainda não há ano."

UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR",
       "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]


def opcoes(pares, cores):
    return [{"label": r, "value": v, "color": cores[i % len(cores)], "position": i} for i, (v, r) in enumerate(pares)]


def desc_espelho(origem):
    return f"Vem da Análise Jurídica ({origem}) e é atualizado sozinho. Para corrigir, altere a análise."


MOEDA_VAZIA = {"amountMicros": None, "currencyCode": "'BRL'"}
CAMPOS_NOVOS = [  # campos da Negociação criados pela etapa "campos"
    {"name": "contatoCom", "label": "Contato com", "type": "SELECT", "icon": "IconUsers",
     "description": "Com quem o comercial fala: o próprio cedente, um herdeiro, o advogado ou um parceiro.",
     "options": opcoes([("CEDENTE", "Cedente"), ("HERDEIRO", "Herdeiro"), ("ADVOGADO", "Advogado"),
                        ("PARCEIRO", "Parceiro")], ["blue", "purple", "orange", "green"])},
    {"name": "tipoRequisicao", "label": "Precatório / RPV", "type": "SELECT", "icon": "IconFileText",
     "description": "O crédito já é precatório, é RPV, ou ainda é direito creditório (sem ofício).",
     "options": opcoes([("PRECATORIO", "Precatório"), ("RPV", "RPV"),
                        ("DIREITO_CREDITORIO", "Direito creditório")], ["turquoise", "sky", "yellow"])},
    {"name": "uf", "label": "UF", "type": "SELECT", "icon": "IconMapPin",
     "description": "UF do ente devedor. Créditos contra a União: \"Federal (União)\".",
     "options": opcoes([(u, u) for u in UFS] + [("FEDERAL", "Federal (União)")], ["gray"])},
    {"name": "propostaMaxima", "label": "Proposta máxima", "type": "CURRENCY", "icon": "IconCash",
     "description": "Valor máximo que pode ser oferecido ao cedente (preenchido pelo closer).",
     "settings": {"format": "full", "decimals": 2}, "defaultValue": MOEDA_VAZIA},
    # Espelhos (o servidor recopia da análise mais recente do negócio; ninguém edita aqui)
    {"name": "analiseAnoOrcamentario", "label": "Ano orçamentário", "type": "TEXT", "icon": "IconCalendar",
     "description": desc_espelho("Ano orçamentário"), "isUIEditable": False, "espelho": "anoOrcamentario"},
    {"name": "analisePrevisaoPagamento", "label": "Previsão de pagamento", "type": "TEXT",
     "icon": "IconCalendarDue", "description": desc_espelho("Previsão Alfred"), "isUIEditable": False,
     "espelho": "previsaoPagamentoAno"},
    {"name": "analiseAnoPagadorEnte", "label": "Ano que o ente paga", "type": "NUMBER",
     "icon": "IconCalendarStats", "description": desc_espelho("Ano pagador pelo ente"), "isUIEditable": False,
     "settings": {"dataType": "int"}, "espelho": "anoPagadorEnte"},
    {"name": "analiseValorAtualizado", "label": "Valor atualizado", "type": "CURRENCY",
     "icon": "IconCurrencyReal", "description": desc_espelho("Valor líquido da pré-análise"),
     "isUIEditable": False, "settings": {"format": "full", "decimals": 2}, "defaultValue": MOEDA_VAZIA,
     "espelho": "calculoAtualizadoValor"},
    {"name": "analiseHonorariosPercentual", "label": "Honorários %", "type": "NUMBER",
     "icon": "IconPercentage", "description": desc_espelho("Honorários contratuais %"), "isUIEditable": False,
     "settings": {"dataType": "float", "decimals": 2}, "espelho": "honorariosContratuaisPercentual"},
    {"name": "analisePendencias", "label": "Pendências", "type": "RICH_TEXT", "icon": "IconClipboardList",
     "description": desc_espelho("Pendências"), "isUIEditable": False, "espelho": "pendenciasProvidenciar"},
]
ESPELHOS = [(c["espelho"], c["name"], c["type"]) for c in CAMPOS_NOVOS if c.get("espelho")]
ROTULOS = {"status": "Etapa do funil", "creditoEmAnalise": "Tipo de crédito"}

TITULO_RESUMO = "Resumo"
NOME_VISAO_RESUMO = "Resumo da Negociação"
SECOES_RESUMO = [
    ("Pessoas envolvidas", ["responsavelComercial", "advogadoJuridico", "contatoCom", "telefone"]),
    ("Informações do crédito", ["cpfCnpjCedente", "numeroProcesso", "numeroPrecatorio", "creditoEmAnalise",
                                "tipoRequisicao", "enteDevedor", "uf", "analiseAnoOrcamentario",
                                "analisePrevisaoPagamento", "analiseAnoPagadorEnte", "valorOficio",
                                "analiseHonorariosPercentual", "analiseValorAtualizado", "propostaMaxima",
                                "tags"]),
    ("Outras informações", ["status", "analisePendencias", "canalOrigem", "origemLead"]),
]
# O que sobra da seção "Resumo" antiga vai para a seção indicada (no topo dela)
SOBRAS_RESUMO = {"recuperado": "Perda", "valorOfertado": "Valores da proposta",
                 "followUpStatus": "Follow-up", "followUpProximoEm": "Follow-up"}
SECAO_RESUMO_ANTIGA = "Resumo"
SECAO_OCULTA = "Sistema"
CARTOES_ANTIGOS = {"Precatório": "precatorio", "Análise Jurídica": "analisesJuridicas"}
VISAO_CARTAO_ANTIGA = "Análise na Negociação"

OBRIGATORIOS_PAF = ["responsavelComercial", "advogadoJuridico", "telefone", "numeroProcesso", "tipoRequisicao",
                    "enteDevedor", "uf", "analiseAnoOrcamentario", "analisePrevisaoPagamento",
                    "analiseAnoPagadorEnte", "analiseValorAtualizado"]
IDEAIS = ["contatoCom", "cpfCnpjCedente", "creditoEmAnalise", "propostaMaxima", "tags", "origemLead"]
# Sinalizados, nunca travam. Honorários % não trava nada (decisão de 14/12): é espelho da análise
# e o closer não consegue preencher.
SO_AVISO = ["numeroPrecatorio", "valorOficio", "analiseHonorariosPercentual"]
REGRAS = {
    "PRE_ANALISE_FINALIZADA": ("Negociação: pré-análise finalizada (Resumo)",
                               OBRIGATORIOS_PAF + [f"aviso:{c}" for c in IDEAIS + SO_AVISO]),
    "PROPOSTA_ENVIADA": ("Negociação: proposta enviada (Resumo)", IDEAIS + [f"aviso:{c}" for c in SO_AVISO]),
}

# UF pelo número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO): J=8 Justiça Estadual (TR = TJ), J=5 Trabalho
# (TR = TRT; 8, 10, 11 e 14 cobrem duas UFs: ficam vazios), J=4 Federal -> "Federal (União)".
UF_TJ = dict(zip([f"{i:02d}" for i in range(1, 28)], ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
                                                      "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
                                                      "RS", "RO", "RR", "SC", "SE", "SP", "TO"]))
UF_TRT = {"01": "RJ", "02": "SP", "03": "MG", "04": "RS", "05": "BA", "06": "PE", "07": "CE", "09": "PR",
          "12": "SC", "13": "PB", "15": "SP", "16": "MA", "17": "ES", "18": "GO", "19": "AL", "20": "SE",
          "21": "RN", "22": "PI", "23": "MT", "24": "MS"}


ENTE_FEDERAL = re.compile(r"\b(UNI[AÃ]O|INSS|FEDERAL|FAZENDA NACIONAL|IBAMA|INCRA|DNIT|FUNASA|ANATEL|ANVISA|"
                          r"CAIXA ECON[OÔ]MICA|UNIVERSIDADE FEDERAL|INSTITUTO FEDERAL)\b", re.I)


def uf_pelo_cnj(numero, ente=None):
    """UF do ente devedor. Ente federal (União, INSS, autarquias) -> Federal, em qualquer justiça
    (ex.: INSS em vara estadual, União na Justiça do Trabalho). Senão, pelo tribunal do nº CNJ.
    Campo com dois números de UFs diferentes: vazio (fica para a pessoa)."""
    if ente and ENTE_FEDERAL.search(ente):
        return "FEDERAL"
    ufs = set()
    for j, tr in re.findall(r"\d{7}-?\d{2}\.?\d{4}\.?(\d)\.?(\d{2})\.?\d{4}", numero or ""):
        ufs.add({"8": UF_TJ.get(tr), "5": UF_TRT.get(tr), "4": "FEDERAL"}.get(j))
    return ufs.pop() if len(ufs) == 1 else None


# ----------------------------------------------------------------------------- API
class ErroApi(Exception):
    def __init__(self, erros):
        super().__init__(json.dumps(erros, ensure_ascii=False)[:900])
        self.erros = erros
        self.nao_encontrado = all(isinstance(e, dict) and (e.get("extensions") or {}).get("code") == "NOT_FOUND"
                                  for e in erros)


class ErroRede(Exception):
    """Sem resposta do servidor (timeout/rede): a gravação pode ou não ter acontecido."""


def _chamar(caminho, corpo=None, metodo="POST"):
    rq = urllib.request.Request(URL + caminho, data=json.dumps(corpo).encode() if corpo is not None else None,
                                method=metodo, headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"],
                                                        "Content-Type": "application/json",
                                                        "User-Agent": "precatur-cliente/1.0"})
    # O Twenty limita as chamadas por minuto e responde "LIMIT_REACHED" (às vezes com HTTP 200):
    # espera a janela passar e repete a MESMA chamada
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
            d.setdefault("errors", [{"message": f"HTTP {e.code}", "extensions": {"subCode": "LIMIT_REACHED"} if e.code == 429 else {}}])
        except (urllib.error.URLError, TimeoutError) as e:
            # Sem resposta: não dá para saber se gravou. Quem chama relê o estado.
            raise ErroRede(str(e)) from e
        limite = isinstance(d, dict) and any(
            (er.get("extensions") or {}).get("subCode") == "LIMIT_REACHED" for er in d.get("errors") or [])
        if limite and tentativa < 5:
            print("   (limite de chamadas do Twenty: esperando 65 s)")
            time.sleep(65)
            continue
        return d


def meta(q, v=None):
    d = _chamar("/metadata", {"query": q, "variables": v or {}})
    if d.get("errors"):
        raise ErroApi(d["errors"])
    return d["data"]


def dados(q, v=None):
    d = _chamar("/graphql", {"query": q, "variables": v or {}})
    if d.get("errors"):
        raise ErroApi(d["errors"])
    return d["data"]


def rest(metodo, caminho, corpo=None):
    d = _chamar(caminho, corpo, metodo)
    if isinstance(d, dict) and d.get("errors"):
        raise ErroApi(d["errors"])
    return d


def objetos():
    d = meta("""{ objects(paging:{first:200}){edges{node{id nameSingular namePlural fields(paging:{first:500}){edges{node{
      id name label type isActive isSystem isUIEditable isLabelSyncedWithName description icon settings options
      relation { type targetObjectMetadata { nameSingular } } }}}}}} }""")
    return {e["node"]["nameSingular"]: {"id": e["node"]["id"], "plural": e["node"]["namePlural"],
                                        "campos": {f["node"]["name"]: f["node"] for f in e["node"]["fields"]["edges"]}}
            for e in d["objects"]["edges"]}


def codigo_no_servidor():
    d = meta('{ __type(name:"FieldsConfiguration"){ fields { name } } }')
    return any(f["name"] == "collapseGroupsByDefault" for f in (d["__type"] or {}).get("fields") or [])


def exigir_codigo(etapa):
    if not SEM_CODIGO and not codigo_no_servidor():
        sys.exit(f"RECUSADO: a etapa '{etapa}' precisa do código do Resumo no servidor (não detectado). "
                 "Espere o deploy ou use --sem-codigo.")


def registro(etapa):
    return os.path.join(PASTA_BACKUP, f"resumo_{etapa}.json")


def salvar(etapa, reg):
    caminho = registro(etapa)
    with open(caminho + ".tmp", "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
    os.replace(caminho + ".tmp", caminho)


def ler_registro(etapa):
    caminho = registro(etapa)
    if not os.path.exists(caminho):
        sys.exit(f"Nada a desfazer: falta {caminho}.")
    with open(caminho, encoding="utf-8") as f:
        reg = json.load(f)
    if reg.get("ambiente") != AMBIENTE:
        sys.exit(f"RECUSADO: o registro é de {reg.get('ambiente')}, não de {AMBIENTE}.")
    return reg


def arquivar(etapa):
    caminho = registro(etapa)
    os.replace(caminho, caminho + time.strftime(".desfeito-%Y%m%d-%H%M%S"))


def todos(plural, campos, filtro=None):
    tipo = plural[0].upper() + plural[1:]
    out, cur = [], None
    while True:
        d = dados("query($f:%sFilterInput,$a:String){ %s(filter:$f, first:200, after:$a){ pageInfo{hasNextPage endCursor} "
                  "edges{node{ %s }} } }" % (TIPO_FILTRO.get(plural, tipo), plural, campos), {"f": filtro, "a": cur})[plural]
        out += [e["node"] for e in d["edges"]]
        if not d["pageInfo"]["hasNextPage"]:
            return out
        cur = d["pageInfo"]["endCursor"]


TIPO_FILTRO = {"analisesJuridicas": "AnaliseJuridica", "negociacoes": "Negociacao"}


def visoes(obj_id, tipos=None):
    filtro = ', viewTypes:[%s]' % ",".join(tipos) if tipos else ""
    return meta("query($o:String){ getViews(objectMetadataId:$o%s){ id name type key position icon visibility "
                "viewFields{ id fieldMetadataId position isVisible size viewFieldGroupId } "
                "viewFieldGroups{ id name position isVisible } "
                "viewFilters{ id fieldMetadataId } viewSorts{ id fieldMetadataId } } }" % filtro,
                {"o": obj_id})["getViews"]


def layouts(obj_id):
    q = """query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE){ id tabs { id title layoutMode
      widgets { id title type isActive objectMetadataId configuration {
        __typename
        ... on FieldConfiguration { configurationType fieldMetadataId viewId fieldDisplayMode }
        ... on FieldsConfiguration { configurationType viewId newFieldDefaultVisibility shouldAllowUserToSeeHiddenFields %s }
      } position { __typename ... on PageLayoutWidgetVerticalListPosition { layoutMode index } } } } } }"""
    return meta(q % ("collapseGroupsByDefault" if codigo_no_servidor() else ""), {"o": obj_id})["getPageLayouts"]


def aba_dos_campos(neg_id):
    abas = []
    for pl in layouts(neg_id):
        for t in pl["tabs"]:
            t["widgets"] = [w for w in t["widgets"] if w.get("isActive", True)]
            if any(w["type"] == "FIELDS" for w in t["widgets"]):
                abas.append(t)
    if len(abas) != 1:
        sys.exit(f"RECUSADO: esperava 1 aba com a lista de campos na Negociação, achei {len(abas)}.")
    aba = abas[0]
    if aba.get("layoutMode") != "VERTICAL_LIST":
        sys.exit(f"RECUSADO: a aba '{aba['title']}' não é uma lista vertical.")
    return aba


def indice(w):
    return (w.get("position") or {}).get("index", 0)


def atualizar_campo(campo_id, update):
    meta("mutation($i:UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
         {"i": {"id": campo_id, "update": update}})


def criar_campo(obj_id, definicao):
    campo = {k: v for k, v in definicao.items() if k != "espelho"}
    campo.update({"objectMetadataId": obj_id, "isNullable": True, "isLabelSyncedWithName": False})
    try:
        fid = meta("mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }",
                   {"i": {"field": campo}})["createOneField"]["id"]
    except ErroRede:
        # Sem resposta: se o campo nasceu, usa o id dele (senão o desfazer não o acharia)
        time.sleep(5)
        nome_obj = next(n for n, o in objetos().items() if o["id"] == obj_id)
        existente = objetos()[nome_obj]["campos"].get(campo["name"])
        if not existente:
            raise
        fid = existente["id"]
    if campo.get("isUIEditable") is False:
        nome_obj = next(n for n, o in objetos().items() if o["id"] == obj_id)
        if objetos()[nome_obj]["campos"][campo["name"]].get("isUIEditable") is not False:
            print(f"   AVISO: {campo['name']} ficou editável na tela (o servidor ignorou isUIEditable); "
                  "a trava do servidor continua barrando a gravação.")
    return fid


def em_lotes(ids, n=50):
    for i in range(0, len(ids), n):
        yield ids[i:i + n]


def texto_do_numero(v):
    if v is None:
        return None
    return str(int(v)) if float(v).is_integer() else str(v)


# ----------------------------------------------------------------------------- etapa: texto
def plano_texto(obj):
    an = obj["analiseJuridica"]
    feito = ler_registro("texto")["campos"] if os.path.exists(registro("texto")) else {}
    print("\n== texto: Análise Jurídica, número -> texto")
    pendente = False
    for nome, rotulo in TEXTO_ANALISE:
        r = feito.get(nome)
        if r and r.get("passo", 0) >= 4:
            print(f"   {nome}: já é texto (registro)")
            continue
        if r:
            print(f"   {nome}: parou no passo {r['passo']} de 4 -> o aplicar retoma")
            pendente = True
            continue
        f = an["campos"].get(nome)
        if f and f["type"] == "TEXT":
            print(f"   {nome}: já é texto")
            continue
        if not f or f["type"] != "NUMBER" or not f["isActive"]:
            sys.exit(f"RECUSADO: analiseJuridica.{nome} não é um número ativo ({f and f['type']}).")
        if f"{nome}Numero" in an["campos"]:
            sys.exit(f"RECUSADO: já existe analiseJuridica.{nome}Numero.")
        pendente = True
        n = len(todos("analisesJuridicas", "id", {nome: {"is": "NOT_NULL"}}))
        vs = visoes(an["id"])
        com = [v["name"] for v in vs if any(x["fieldMetadataId"] == f["id"] for x in v["viewFields"])]
        filtros = [v["name"] for v in vs if any(x["fieldMetadataId"] == f["id"] for x in v["viewFilters"] + v["viewSorts"])]
        print(f"   {nome} ({rotulo}): {n} análises com valor; aparece em {len(com)} visões: " + ", ".join(com))
        if filtros:
            sys.exit(f"RECUSADO: filtro/ordenação por {nome} nas visões {filtros} (número). Ajuste na tela antes.")
    return pendente


def aplicar_texto(obj):
    if not plano_texto(obj):
        print("   nada a fazer")
        return
    an = obj["analiseJuridica"]
    reg = ler_registro("texto") if os.path.exists(registro("texto")) else {"ambiente": AMBIENTE, "campos": {}}
    for nome, rotulo in TEXTO_ANALISE:
        r = reg["campos"].get(nome)
        if r and r.get("passo", 0) >= 4:
            continue
        if not r:
            f = an["campos"][nome]
            if f["type"] == "TEXT":
                continue
            valores = {a["id"]: a[nome] for a in todos("analisesJuridicas", f"id {nome}", {nome: {"is": "NOT_NULL"}})}
            vfs = [dict(x, viewId=v["id"]) for v in visoes(an["id"]) for x in v["viewFields"]
                   if x["fieldMetadataId"] == f["id"]]
            r = {"antigo_id": f["id"], "antigo": {k: f[k] for k in ("label", "description", "icon", "isLabelSyncedWithName")},
                 "valores": valores, "viewFields_antigos": vfs, "novo_id": None, "viewFields_novos": [], "passo": 0}
            reg["campos"][nome] = r
            salvar("texto", reg)  # antes de gravar: valores originais guardados
        valores = r["valores"]

        if r["passo"] < 1:
            atualizar_campo(r["antigo_id"], {"name": f"{nome}Numero", "label": f"{rotulo} (número, antigo)",
                                             "isLabelSyncedWithName": False})
            r["passo"] = 1
            salvar("texto", reg)
        if r["passo"] < 2:
            atual = objetos()["analiseJuridica"]["campos"].get(nome)
            if atual and atual["type"] == "TEXT":  # caiu depois de criar: reaproveita
                r["novo_id"] = atual["id"]
            else:
                r["novo_id"] = criar_campo(an["id"], {"name": nome, "label": rotulo, "type": "TEXT",
                                                      "icon": r["antigo"]["icon"], "description": DESC_TEXTO})
            r["passo"] = 2
            salvar("texto", reg)
        if r["passo"] < 3:
            # Retomada: o que alguém já digitou no campo novo não é sobrescrito
            ja_tem = {a["id"] for a in todos("analisesJuridicas", f"id {nome}", {nome: {"is": "NOT_NULL"}})
                      if (a.get(nome) or "").strip()}
            porvalor = {}
            for i, v in valores.items():
                if i in ja_tem:
                    continue
                porvalor.setdefault(texto_do_numero(v), []).append(i)
            for texto, ids in porvalor.items():
                for lote in em_lotes(ids):
                    dados("mutation($f:AnaliseJuridicaFilterInput!,$d:AnaliseJuridicaUpdateInput!){ "
                          "updateAnalisesJuridicas(filter:$f, data:$d){ id } }",
                          {"f": {"id": {"in": lote}}, "d": {nome: texto}})
            r["passo"] = 3
            salvar("texto", reg)
        if r["passo"] < 4:
            # O Twenty já cria a coluna do campo novo nas visões: ela toma o lugar da antiga
            # (mesma posição, seção e visibilidade); onde a antiga não estava, fica oculta
            antigas = {x["viewId"]: x for x in r["viewFields_antigos"]}
            for v in visoes(an["id"]):
                nova = next((x for x in v["viewFields"] if x["fieldMetadataId"] == r["novo_id"]), None)
                velha = antigas.get(v["id"])
                if velha is None and nova is None:
                    continue
                if velha is None:
                    upd = {"isVisible": False}
                else:
                    upd = {"position": velha["position"], "isVisible": velha["isVisible"],
                           "viewFieldGroupId": velha.get("viewFieldGroupId")}
                    if velha.get("size"):
                        upd["size"] = velha["size"]
                if nova is None:
                    cri = {"viewId": v["id"], "fieldMetadataId": r["novo_id"], **{k: x for k, x in upd.items() if x is not None}}
                    nova_id = meta("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
                                   {"i": cri})["createViewField"]["id"]
                else:
                    meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                         {"i": {"id": nova["id"], "update": upd}})
                    nova_id = nova["id"]
                if nova_id not in r["viewFields_novos"]:
                    r["viewFields_novos"].append(nova_id)
                salvar("texto", reg)
            atualizar_campo(r["antigo_id"], {"isActive": False})
            r["passo"] = 4
            salvar("texto", reg)

        conferidos = {a["id"]: a[nome] for a in todos("analisesJuridicas", f"id {nome}", {nome: {"is": "NOT_NULL"}})}
        erradas = [i for i, v in valores.items() if not (conferidos.get(i) or "").strip()]
        print(f"   {nome}: {len(conferidos)} análises com texto (eram {len(valores)} com número); "
              f"diferentes: {len(erradas)}")
        if erradas:
            sys.exit(f"ATENÇÃO: {len(erradas)} análises sem o valor copiado (ex.: {erradas[:3]}). Registro mantido.")
    print("APLICADO (texto).")


def desfazer_texto(obj):
    reg = ler_registro("texto")
    an = obj["analiseJuridica"]
    for nome, rotulo in TEXTO_ANALISE:
        r = reg["campos"].get(nome)
        if not r:
            continue
        perdidos = []
        if r.get("novo_id"):
            # Valores digitados depois: número volta ao campo antigo; texto livre fica no campo de texto
            textos = {a["id"]: a[nome] for a in todos("analisesJuridicas", f"id {nome}", {nome: {"is": "NOT_NULL"}})}
            porvalor = {}
            for i, t in textos.items():
                t2 = (t or "").strip()
                if re.fullmatch(r"\d{4}", t2):
                    if r["valores"].get(i) is None or texto_do_numero(r["valores"][i]) != t2:
                        porvalor.setdefault(int(t2), []).append(i)
                elif t2:
                    perdidos.append(i)
            livre = f"{nome}Texto"
            if livre in an["campos"]:  # sobra de um ciclo aplicar/desfazer anterior
                livre = f"{nome}Texto{time.strftime('%Y%m%d%H%M')}"
            atualizar_campo(r["novo_id"], {"name": livre, "label": f"{rotulo} (texto)",
                                           "isLabelSyncedWithName": False})
            atualizar_campo(r["novo_id"], {"isActive": False})
            for vid in r["viewFields_novos"]:
                try:
                    meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                         {"i": {"id": vid, "update": {"isVisible": False}}})
                except ErroApi as e:
                    if not e.nao_encontrado:
                        raise
        else:
            porvalor = {}
        if r.get("passo", 0) >= 1:
            atualizar_campo(r["antigo_id"], {"isActive": True})
            atualizar_campo(r["antigo_id"], {"name": nome, "label": r["antigo"]["label"],
                                             "isLabelSyncedWithName": r["antigo"]["isLabelSyncedWithName"]})
            for valor, ids in porvalor.items():
                for lote in em_lotes(ids):
                    dados("mutation($f:AnaliseJuridicaFilterInput!,$d:AnaliseJuridicaUpdateInput!){ "
                          "updateAnalisesJuridicas(filter:$f, data:$d){ id } }",
                          {"f": {"id": {"in": lote}}, "d": {nome: valor}})
            # Desativar apagou as colunas do campo antigo nas visões: recria onde faltar
            vs = {v["id"]: v for v in visoes(an["id"])}
            for x in r.get("viewFields_antigos", []):
                v = vs.get(x["viewId"])
                if not v or any(y["fieldMetadataId"] == r["antigo_id"] for y in v["viewFields"]):
                    continue
                novo = {"viewId": x["viewId"], "fieldMetadataId": r["antigo_id"], "position": x["position"],
                        "isVisible": x["isVisible"]}
                if x.get("size"):
                    novo["size"] = x["size"]
                if x.get("viewFieldGroupId"):
                    novo["viewFieldGroupId"] = x["viewFieldGroupId"]
                try:
                    meta("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }", {"i": novo})
                except ErroApi as e:
                    print(f"   (coluna na visão {v['name']} não recriada: {e})")
        print(f"   {nome}: de volta a número ({sum(len(v) for v in porvalor.values())} valores novos copiados); "
              f"{len(perdidos)} com texto livre ficaram só em {nome}Texto (desativado)")
    arquivar("texto")
    print("DESFEITO (texto).")


# ----------------------------------------------------------------------------- etapa: campos
def plano_campos(obj):
    neg, an = obj["negociacao"], obj["analiseJuridica"]
    print("\n== campos: Negociação")
    for c in CAMPOS_NOVOS:
        f = neg["campos"].get(c["name"])
        estado = "a criar" if not f else ("existe" if f["isActive"] else "existe DESATIVADO (reativa)")
        extra = f"  [espelho de analiseJuridica.{c['espelho']}]" if c.get("espelho") else ""
        print(f"   {c['name']:30} {c['type']:10} {c['label']!r:28} {estado}{extra}")
        if c.get("espelho"):
            origem = an["campos"].get(c["espelho"])
            if not origem or not origem["isActive"]:
                sys.exit(f"RECUSADO: analiseJuridica.{c['espelho']} não existe/ativo (rode a etapa texto antes?).")
            tipo_esperado = {"TEXT": "TEXT", "NUMBER": "NUMBER", "CURRENCY": "CURRENCY", "RICH_TEXT": "RICH_TEXT"}[c["type"]]
            if origem["type"] != tipo_esperado:
                sys.exit(f"RECUSADO: analiseJuridica.{c['espelho']} é {origem['type']}, o espelho é {c['type']} "
                         "(rode a etapa texto antes).")
        if f and f["type"] != c["type"]:
            sys.exit(f"RECUSADO: negociacao.{c['name']} já existe com tipo {f['type']}.")
    for nome, rotulo in ROTULOS.items():
        f = neg["campos"][nome]
        print(f"   rótulo {nome}: {f['label']!r} -> {rotulo!r}")


def aplicar_campos(obj):
    plano_campos(obj)
    neg = obj["negociacao"]
    reg = {"ambiente": AMBIENTE, "criados": [], "reativados": [], "rotulos": {}}
    if os.path.exists(registro("campos")):
        reg = ler_registro("campos")
    for c in CAMPOS_NOVOS:
        f = neg["campos"].get(c["name"])
        if not f:
            reg["criados"].append(criar_campo(neg["id"], c))
        elif not f["isActive"]:
            atualizar_campo(f["id"], {"isActive": True})
            reg["reativados"].append(f["id"])
        salvar("campos", reg)
    for nome, rotulo in ROTULOS.items():
        f = neg["campos"][nome]
        if f["label"] != rotulo:
            reg["rotulos"].setdefault(nome, {"id": f["id"], "label": f["label"],
                                             "isLabelSyncedWithName": f["isLabelSyncedWithName"]})
            # isLabelSyncedWithName False: trocar o rótulo NÃO pode renomear o campo (status!)
            atualizar_campo(f["id"], {"label": rotulo, "isLabelSyncedWithName": False})
            salvar("campos", reg)
    obj2 = objetos()["negociacao"]["campos"]
    for nome in ROTULOS:
        if nome not in obj2:
            sys.exit(f"ERRO GRAVE: negociacao.{nome} sumiu depois de trocar o rótulo. Desfaça já.")
    print("APLICADO (campos).")


def desfazer_campos(obj):
    reg = ler_registro("campos")
    for nome, antes in reg["rotulos"].items():
        atualizar_campo(antes["id"], {"label": antes["label"], "isLabelSyncedWithName": False})
    # Campos criados ficam DESATIVADOS (não apagados): o que foi digitado continua guardado
    for fid in reg["criados"] + reg["reativados"]:
        try:
            atualizar_campo(fid, {"isActive": False})
        except ErroApi as e:
            if not e.nao_encontrado:
                raise
    arquivar("campos")
    print("DESFEITO (campos): campos novos desativados, rótulos de volta.")


# ----------------------------------------------------------------------------- etapa: carga
def valor_espelho(tipo, v):
    if tipo == "CURRENCY":
        v = v or {}
        return {"amountMicros": int(v["amountMicros"]) if v.get("amountMicros") is not None else None,
                "currencyCode": v.get("currencyCode") or "BRL"}
    if tipo == "RICH_TEXT":
        v = v or {}
        return {"blocknote": v.get("blocknote"), "markdown": v.get("markdown")}
    if tipo == "NUMBER":
        return None if v in (None, "") else float(v) if not float(v).is_integer() else int(v)
    return None if v in (None, "") else str(v)


def comparavel(tipo, v):
    v = valor_espelho(tipo, v)
    if tipo == "CURRENCY":
        return None if v["amountMicros"] is None else (v["amountMicros"], v["currencyCode"])
    if tipo == "RICH_TEXT":
        vazio = not (v["blocknote"] or "").strip() and not (v["markdown"] or "").strip()
        return None if vazio else (v["blocknote"], v["markdown"])
    return v


def selecao_espelho():
    partes = []
    for origem, destino, tipo in ESPELHOS:
        sub = {"CURRENCY": "{ amountMicros currencyCode }", "RICH_TEXT": "{ blocknote markdown }"}.get(tipo, "")
        partes.append((origem, destino, sub))
    return partes


def calcular_carga():
    partes = selecao_espelho()
    negs = todos("negociacoes", "id numeroProcesso enteDevedor uf " + " ".join(f"{d} {s}" for _, d, s in partes))
    ans = todos("analisesJuridicas", "id negociacaoId createdAt " + " ".join(f"{o} {s}" for o, _, s in partes),
                {"negociacaoId": {"is": "NOT_NULL"}})
    recente = {}
    for a in sorted(ans, key=lambda a: a["createdAt"], reverse=True):
        recente.setdefault(a["negociacaoId"], a)
    mudancas = []
    for n in negs:
        a = recente.get(n["id"])
        upd = {}
        for origem, destino, tipo in ESPELHOS:
            alvo = a.get(origem) if a else None
            if comparavel(tipo, alvo) != comparavel(tipo, n.get(destino)):
                upd[destino] = valor_espelho(tipo, alvo)
        uf = uf_pelo_cnj(n.get("numeroProcesso"), n.get("enteDevedor")) if not n.get("uf") else None
        mudancas.append((n, upd, uf))
    return negs, [m for m in mudancas if m[1] or m[2]]


def plano_carga(obj):
    print("\n== carga: espelho da análise + UF pelo CNJ")
    faltam = [c["name"] for c in CAMPOS_NOVOS if c["name"] not in obj["negociacao"]["campos"]]
    if faltam:
        print(f"   (a etapa campos ainda não rodou: faltam {faltam})")
        return None
    negs, mud = calcular_carga()
    print(f"   {len(negs)} negócios; espelho a gravar em {sum(1 for m in mud if m[1])}; "
          f"UF a preencher em {sum(1 for m in mud if m[2])}")
    amostra = [m for m in mud if m[2]][:8]
    for n, _, uf in amostra:
        print(f"      UF {uf:8} <- {(n.get('enteDevedor') or '')[:40]!r:42} {(n.get('numeroProcesso') or '')[:30]}")
    return mud


def aplicar_carga(obj):
    exigir_codigo("carga")
    mud = plano_carga(obj)
    if mud is None:
        sys.exit("RECUSADO: rode a etapa campos antes.")
    reg = {"ambiente": AMBIENTE, "antes": {}, "depois": {}} if not os.path.exists(registro("carga")) else ler_registro("carga")
    reg.setdefault("depois", {})
    # Negócios com a MESMA gravação vão juntos (ex.: todos os de UF "SP"): poucas chamadas,
    # abaixo do limite do Twenty
    grupos = {}
    for n, upd, uf in mud:
        data = dict(upd)
        if uf:
            data["uf"] = uf
        reg["antes"].setdefault(n["id"], {c: n.get(c) for c in data})
        reg["depois"].setdefault(n["id"], {}).update(data)
        grupos.setdefault(json.dumps(data, sort_keys=True, ensure_ascii=False), []).append(n["id"])
    salvar("carga", reg)  # valores anteriores guardados ANTES de gravar
    feitos = 0
    for chave, ids in grupos.items():
        for lote in em_lotes(ids):
            dados("mutation($f:NegociacaoFilterInput!,$d:NegociacaoUpdateInput!){ updateNegociacoes(filter:$f, data:$d){ id } }",
                  {"f": {"id": {"in": lote}}, "d": json.loads(chave)})
            feitos += len(lote)
            time.sleep(0.7)  # abaixo de 100 chamadas por minuto
    print(f"APLICADO (carga): {feitos} negócios em {len(grupos)} gravações diferentes.")


def desfazer_carga(obj):
    reg = ler_registro("carga")
    depois = reg.get("depois") or {}
    partes = selecao_espelho()
    atuais = {n["id"]: n for n in todos("negociacoes", "id uf " + " ".join(f"{d} {s}" for _, d, s in partes))}
    tipos = {d: t for _, d, t in ESPELHOS}
    grupos, mantidos = {}, 0
    for nid, antes in reg["antes"].items():
        atual = atuais.get(nid)
        if not atual:
            continue
        data = {}
        for c, v in antes.items():
            tipo = tipos.get(c)
            registrado = depois.get(nid) or {}
            if c in registrado:  # registro sem "depois" (1ª versão): volta sempre
                gravado = registrado[c]
                igual = (comparavel(tipo, atual.get(c)) == comparavel(tipo, gravado)) if tipo else atual.get(c) == gravado
            else:
                igual = True
            if not igual:
                mantidos += 1  # alguém mudou depois da carga: fica como está
                continue
            data[c] = valor_espelho(tipo, v) if tipo else v
        if data:
            grupos.setdefault(json.dumps(data, sort_keys=True, ensure_ascii=False), []).append(nid)
    for chave, ids in grupos.items():
        for lote in em_lotes(ids):
            dados("mutation($f:NegociacaoFilterInput!,$d:NegociacaoUpdateInput!){ updateNegociacoes(filter:$f, data:$d){ id } }",
                  {"f": {"id": {"in": lote}}, "d": json.loads(chave)})
            time.sleep(0.7)
    arquivar("carga")
    print(f"DESFEITO (carga): {sum(len(v) for v in grupos.values())} negócios voltaram; "
          f"{mantidos} valores mudados depois da carga ficaram como estão.")


# ----------------------------------------------------------------------------- etapa: layout
# Blocos de campos e de notas só podem ser criados/configurados salvando o layout INTEIRO
# (updatePageLayoutWithTabsAndWidgets, o mesmo caminho da tela). O layout é lido com todos os
# campos de cada tipo de bloco (descobertos pela própria API) e devolvido igual, trocando só a Home.
_FRAGMENTOS = {}


def _escalares(tipo):
    t = meta('query($n:String!){ __type(name:$n){ kind fields{ name type{ kind name ofType{ kind name ofType{ kind name } } } } possibleTypes{ name } } }',
             {"n": tipo})["__type"]
    return t


def _fragmento_uniao(uniao):
    if uniao in _FRAGMENTOS:
        return _FRAGMENTOS[uniao]
    partes = []
    for pt in _escalares(uniao)["possibleTypes"]:
        campos = []
        for f in _escalares(pt["name"])["fields"]:
            k = f["type"]
            while k["kind"] in ("NON_NULL", "LIST"):
                k = k["ofType"]
            if k["kind"] in ("SCALAR", "ENUM"):
                campos.append(f["name"])
            else:
                campos.append(f"{f['name']}__COMPLEXO")
        partes.append((pt["name"], campos))
    _FRAGMENTOS[uniao] = partes
    return partes


def layout_completo(neg_id):
    conf = _fragmento_uniao("WidgetConfiguration")
    pos = _fragmento_uniao("PageLayoutWidgetPosition")
    complexos = {nome: [c for c in cs if c.endswith("__COMPLEXO")] for nome, cs in conf}
    q_conf = " ".join(f"... on {n} {{ {' '.join(c for c in cs if not c.endswith('__COMPLEXO'))} }}" for n, cs in conf)
    q_pos = " ".join(f"... on {n} {{ {' '.join(cs)} }}" for n, cs in pos)
    q = ("query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE){ id name type objectMetadataId "
         "tabs { id title position icon layoutMode isActive widgets { id pageLayoutTabId title type isActive objectMetadataId "
         "gridPosition { row column rowSpan columnSpan } position { __typename %s } "
         "configuration { __typename %s } conditionalDisplay conditionalAvailabilityExpression } } } }" % (q_pos, q_conf))
    pls = meta(q, {"o": neg_id})["getPageLayouts"]
    if len(pls) != 1:
        sys.exit(f"RECUSADO: esperava 1 layout de página da Negociação, achei {len(pls)}.")
    pl = pls[0]
    # Aba desativada reenviada volta a aparecer (o servidor reativa): só as ativas vão;
    # as omitidas não são apagadas (o servidor só remove o que está ativo)
    pl["tabs"] = [t for t in pl["tabs"] if t.get("isActive", True)]
    for t in pl["tabs"]:
        t["widgets"] = [w for w in t["widgets"] if w.get("isActive", True)]
        for w in t["widgets"]:
            tipo = (w.get("configuration") or {}).get("__typename")
            if complexos.get(tipo):
                sys.exit(f"RECUSADO: o bloco '{w['title']}' tem configuração com objetos ({complexos[tipo]}); "
                         "salvar o layout inteiro poderia perdê-la.")
    return pl


def _limpo(d):
    return {k: v for k, v in (d or {}).items() if k != "__typename" and v is not None} if d else None


def salvar_layout(pl, widgets_por_aba):
    """Grava o layout inteiro; widgets_por_aba troca a lista de blocos das abas indicadas."""
    abas = []
    for t in sorted(pl["tabs"], key=lambda t: t["position"]):
        ws = widgets_por_aba.get(t["id"], t["widgets"])
        abas.append({"id": t["id"], "title": t["title"], "position": t["position"], "icon": t.get("icon"),
                     "layoutMode": t["layoutMode"],
                     "widgets": [{"id": w["id"], "pageLayoutTabId": t["id"], "title": w["title"], "type": w["type"],
                                  "objectMetadataId": w.get("objectMetadataId"), "gridPosition": w["gridPosition"],
                                  "position": _limpo(w.get("position")), "configuration": _limpo(w.get("configuration")),
                                  "conditionalDisplay": w.get("conditionalDisplay"),
                                  "conditionalAvailabilityExpression": w.get("conditionalAvailabilityExpression")}
                                 for w in ws]})
    meta("mutation($id:String!,$i:UpdatePageLayoutWithTabsInput!){ updatePageLayoutWithTabsAndWidgets(id:$id, input:$i){ id } }",
         {"id": pl["id"], "i": {"name": pl["name"], "type": pl["type"], "objectMetadataId": pl["objectMetadataId"],
                                "tabs": abas}})


def aba_home(pl):
    abas = [t for t in pl["tabs"] if any(w["type"] == "FIELDS" for w in t["widgets"])]
    if len(abas) != 1 or abas[0]["layoutMode"] != "VERTICAL_LIST":
        sys.exit(f"RECUSADO: esperava 1 aba (lista vertical) com o bloco de campos, achei {len(abas)}.")
    return abas[0]


def grupos_do_widget(view):
    gs = sorted(view["viewFieldGroups"], key=lambda g: g["position"])
    por = {g["id"]: [] for g in gs}
    for x in view["viewFields"]:
        if x.get("viewFieldGroupId") in por:
            por[x["viewFieldGroupId"]].append(x)
    return [{"id": g["id"], "name": g["name"], "position": g["position"], "isVisible": g["isVisible"],
             "fields": [{"viewFieldId": x["id"], "fieldMetadataId": x["fieldMetadataId"], "isVisible": x["isVisible"],
                         "position": x["position"]} for x in sorted(por[g["id"]], key=lambda x: x["position"])]}
            for g in gs]


def upsert_widget(widget_id, grupos):
    meta("mutation($i:UpsertFieldsWidgetInput!){ upsertFieldsWidget(input:$i){ id } }",
         {"i": {"widgetId": widget_id, "groups": grupos}})


def estado_layout(obj):
    neg = obj["negociacao"]
    pl = layout_completo(neg["id"])
    aba = aba_home(pl)
    ids_rel = {neg["campos"][c]["id"] for c in CARTOES_ANTIGOS.values()}
    cartoes = [w for w in aba["widgets"] if w["type"] == "FIELD" and w["title"] in CARTOES_ANTIGOS
               and (w.get("configuration") or {}).get("fieldMetadataId") in ids_rel]
    resumo = [w for w in aba["widgets"] if w["type"] == "FIELDS" and w["title"] == TITULO_RESUMO]
    principal = [w for w in aba["widgets"] if w["type"] == "FIELDS" and w["title"] != TITULO_RESUMO]
    if len(principal) != 1:
        sys.exit(f"RECUSADO: esperava 1 bloco de campos principal, achei {len(principal)}.")
    vs_neg = {v["id"]: v for v in visoes(neg["id"], ["FIELDS_WIDGET"])}
    vs_an = [v for v in visoes(obj["analiseJuridica"]["id"], ["FIELDS_WIDGET"]) if v["name"] == VISAO_CARTAO_ANTIGA]
    return pl, aba, cartoes, resumo, principal[0], vs_neg, vs_an


def plano_layout(obj):
    print("\n== layout: página da Negociação")
    pl, aba, cartoes, resumo, principal, vs_neg, vs_an = estado_layout(obj)
    print(f"   aba '{aba['title']}' hoje:")
    for w in sorted(aba["widgets"], key=indice):
        print(f"      {indice(w)}  {w['type']:6} {w['title']}")
    if resumo:
        print("   JÁ APLICADO (existe o bloco Resumo).")
        return
    neg = obj["negociacao"]["campos"]
    faltam = [c for _, cs in SECOES_RESUMO for c in cs if c not in neg or not neg[c]["isActive"]]
    if faltam:
        sys.exit(f"RECUSADO: campos do Resumo que não existem/ativos: {faltam} (rode a etapa campos antes).")
    vprin = vs_neg.get((principal.get("configuration") or {}).get("viewId"))
    if not vprin:
        sys.exit("RECUSADO: o bloco de campos principal não tem visão.")
    nomes = [g["name"] for g in grupos_do_widget(vprin)]
    for alvo in set(SOBRAS_RESUMO.values()):
        if alvo not in nomes:
            sys.exit(f"RECUSADO: a seção '{alvo}' não existe no bloco de campos.")
    print(f"   sai: {[w['title'] for w in cartoes]} e a visão '{VISAO_CARTAO_ANTIGA}' ({len(vs_an)})")
    print(f"   entra no topo: bloco '{TITULO_RESUMO}':")
    for nome, cs in SECOES_RESUMO:
        print(f"      [{nome}] " + ", ".join(neg[c]["label"] for c in cs))
    print("   depois: o bloco de campos com as seções recolhidas")
    print(f"   seção '{SECAO_RESUMO_ANTIGA}' antiga sai; sobras: {SOBRAS_RESUMO}")


def novo_widget(aba_id, obj_id, titulo, tipo, indice_, conf):
    return {"id": str(uuid.uuid4()), "title": titulo, "type": tipo, "objectMetadataId": obj_id,
            "gridPosition": {"row": 0, "column": 0, "rowSpan": 1, "columnSpan": 12},
            "position": {"layoutMode": "VERTICAL_LIST", "index": indice_}, "configuration": conf,
            "conditionalDisplay": None, "conditionalAvailabilityExpression": None, "pageLayoutTabId": aba_id}


def grupos_principal(reg, neg):
    no_resumo = {neg["campos"][c]["id"] for _, cs in SECOES_RESUMO for c in cs}
    sobras = {neg["campos"][c]["id"]: secao for c, secao in SOBRAS_RESUMO.items() if c in neg["campos"]}
    grupos = [dict(g, fields=[dict(f) for f in g["fields"]]) for g in reg["principal"]["grupos"]]
    antigo = next((g for g in grupos if g["name"] == SECAO_RESUMO_ANTIGA), None)
    oculto = next((g for g in grupos if g["name"] == SECAO_OCULTA), None)
    if not oculto:
        oculto = {"id": str(uuid.uuid4()), "name": SECAO_OCULTA, "position": 99, "isVisible": False, "fields": []}
        grupos.append(oculto)
    topo = {}
    for g in grupos:
        manter = []
        for f in g["fields"]:
            if g is oculto:
                manter.append(f)
            elif f["fieldMetadataId"] in no_resumo:
                oculto["fields"].append(dict(f, isVisible=False))
            elif g is antigo and f["fieldMetadataId"] in sobras:
                topo.setdefault(sobras[f["fieldMetadataId"]], []).append(f)
            elif g is antigo:
                oculto["fields"].append(dict(f, isVisible=False))
            else:
                manter.append(f)
        g["fields"] = manter
    for g in grupos:
        g["fields"] = topo.get(g["name"], []) + g["fields"]
        for i, f in enumerate(g["fields"]):
            f["position"] = i
    return [g for g in grupos if g is not antigo]


def aplicar_layout(obj):
    exigir_codigo("layout")
    if os.path.exists(registro("layout")):
        sys.exit(f"RECUSADO: já existe {registro('layout')} (rode o desfazer antes).")
    plano_layout(obj)
    pl, aba, cartoes, resumo, principal, vs_neg, vs_an = estado_layout(obj)
    if resumo:
        sys.exit("RECUSADO: já existe o bloco Resumo.")
    neg = obj["negociacao"]
    reg = {"ambiente": AMBIENTE, "versao": 2, "aba": aba["id"],
           "home_original": aba["widgets"],
           "visao_cartao": [{"id": v["id"], "name": v["name"], "icon": v["icon"],
                             "campos": [x["fieldMetadataId"] for x in sorted(v["viewFields"], key=lambda x: x["position"])
                                        if x["isVisible"]]} for v in vs_an],
           "principal": {"id": principal["id"], "configuration": principal["configuration"],
                         "grupos": grupos_do_widget(vs_neg[principal["configuration"]["viewId"]])},
           "criados": {"visao": str(uuid.uuid4()), "resumo": None, "notas": None}, "passo": 0}
    salvar("layout", reg)

    # 1) visão do Resumo (id gerado aqui: se a resposta se perder, o desfazer acha)
    meta("mutation($i:CreateViewInput!){ createView(input:$i){ id } }",
         {"i": {"id": reg["criados"]["visao"], "name": NOME_VISAO_RESUMO, "objectMetadataId": neg["id"],
                "type": "FIELDS_WIDGET", "icon": "IconListDetails", "visibility": "WORKSPACE"}})
    reg["passo"] = 1
    salvar("layout", reg)

    # 2) Home = Resumo e o bloco de campos (seções recolhidas); cartões saem
    w_resumo = novo_widget(aba["id"], neg["id"], TITULO_RESUMO, "FIELDS", 0,
                           {"configurationType": "FIELDS", "viewId": reg["criados"]["visao"],
                            "newFieldDefaultVisibility": False})
    reg["criados"]["resumo"] = w_resumo["id"]
    salvar("layout", reg)
    resto = [dict(w) for w in sorted(aba["widgets"], key=indice) if w["id"] not in {c["id"] for c in cartoes}]
    for i, w in enumerate(resto):
        w["position"] = {"layoutMode": "VERTICAL_LIST", "index": 1 + i}
        if w["id"] == principal["id"]:
            w["configuration"] = dict(_limpo(w["configuration"]), collapseGroupsByDefault=True)
    salvar_layout(pl, {aba["id"]: [w_resumo] + resto})
    reg["passo"] = 2
    salvar("layout", reg)

    # 3) a visão do cartão antigo da análise não serve mais
    for v in vs_an:
        meta("mutation($id:String!){ destroyView(id:$id) }", {"id": v["id"]})
    reg["passo"] = 3
    salvar("layout", reg)

    # 4) seções do Resumo e reorganização do bloco principal
    upsert_widget(w_resumo["id"], [
        {"id": str(uuid.uuid4()), "name": nome, "position": pos, "isVisible": True,
         "fields": [{"fieldMetadataId": neg["campos"][c]["id"], "isVisible": True, "position": i}
                    for i, c in enumerate(cs)]}
        for pos, (nome, cs) in enumerate(SECOES_RESUMO)])
    reg["passo"] = 4
    salvar("layout", reg)
    upsert_widget(principal["id"], grupos_principal(reg, neg))
    reg["passo"] = 5
    salvar("layout", reg)
    print("APLICADO (layout).")


def desfazer_layout(obj):
    reg = ler_registro("layout")
    neg = obj["negociacao"]

    def tentar(q, v):
        try:
            meta(q, v)
        except ErroApi as e:
            if not e.nao_encontrado:
                raise

    if reg.get("passo", 0) >= 5:
        upsert_widget(reg["principal"]["id"], reg["principal"]["grupos"])
    # visão do cartão da análise: recriada com o MESMO id (o cartão aponta para ela)
    existentes = {v["id"] for v in visoes(obj["analiseJuridica"]["id"], ["FIELDS_WIDGET"])}
    for v in reg["visao_cartao"]:
        if v["id"] in existentes:
            continue
        meta("mutation($i:CreateViewInput!){ createView(input:$i){ id } }",
             {"i": {"id": v["id"], "name": v["name"], "objectMetadataId": obj["analiseJuridica"]["id"],
                    "type": "FIELDS_WIDGET", "icon": v["icon"] or "IconScale", "visibility": "WORKSPACE"}})
        for pos, fid in enumerate(v["campos"]):
            meta("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
                 {"i": {"viewId": v["id"], "fieldMetadataId": fid, "position": pos, "isVisible": True}})
    # Home volta ao que era: o que o script criou sai; o resto (inclusive o que alguém mudou
    # na tela depois) fica, com a configuração original do bloco principal
    pl = layout_completo(neg["id"])
    aba = next(t for t in pl["tabs"] if t["id"] == reg["aba"])
    criados = {reg["criados"].get("resumo"), reg["criados"].get("notas")} - {None}
    atuais = {w["id"]: w for w in aba["widgets"] if w["id"] not in criados}
    original = {w["id"]: w for w in reg.get("home_original") or []}
    if not original:  # registro da 1ª versão do script
        original = {}
        for c in reg.get("cartoes", []):
            wid = c.get("id") or str(uuid.uuid4())
            original[wid] = dict(c, id=wid, type="FIELD",
                                 gridPosition={"row": 0, "column": 0, "rowSpan": 1, "columnSpan": 12},
                                 position={"layoutMode": "VERTICAL_LIST", "index": c["index"]})
        for wid, idx in reg.get("posicoes", {}).items():
            if wid in atuais:
                atuais[wid] = dict(atuais[wid], position={"layoutMode": "VERTICAL_LIST", "index": idx})
    for wid, w in original.items():
        if wid not in atuais:
            atuais[wid] = w
        else:
            atuais[wid] = dict(atuais[wid], position=w.get("position") or atuais[wid].get("position"))
    if reg["principal"]["id"] in atuais:
        conf = dict(_limpo(reg["principal"]["configuration"]))
        conf.pop("collapseGroupsByDefault", None)
        atuais[reg["principal"]["id"]] = dict(atuais[reg["principal"]["id"]], configuration=conf)
    salvar_layout(pl, {aba["id"]: sorted(atuais.values(), key=indice)})
    if reg["criados"].get("visao"):
        tentar("mutation($id:String!){ destroyView(id:$id) }", {"id": reg["criados"]["visao"]})
    arquivar("layout")
    print("DESFEITO (layout).")


# ----------------------------------------------------------------------------- etapa: regras
def regras_atuais():
    return [r for r in rest("GET", "/rest/regrasEtapa?limit=200")["data"]["regrasEtapa"]
            if r["objectNameSingular"] == "negociacao" and r["stageFieldName"] == "status"]


def plano_regras(obj):
    print("\n== regras: Negociação")
    neg = obj["negociacao"]["campos"]
    opcoes_status = {o["value"] for o in neg["status"]["options"]}
    atuais = {r["stageValue"]: r for r in regras_atuais()}
    for etapa, (nome, itens) in REGRAS.items():
        if etapa not in opcoes_status:
            sys.exit(f"RECUSADO: a etapa {etapa} não existe no status da Negociação.")
        faltam = [i for i in itens if i.split(":")[-1] not in neg]
        if faltam:
            sys.exit(f"RECUSADO: itens sem campo na Negociação: {faltam} (rode a etapa campos antes).")
        antes = atuais.get(etapa)
        print(f"   {etapa}: " + ("nova regra" if not antes else
                                 f"JÁ EXISTE: os itens atuais ficam e os novos entram ({antes['requiredFieldNames']})"))
        print(f"      trava: {[neg[i]['label'] for i in itens if not i.startswith('aviso:')]}")
        print(f"      aviso: {[neg[i[6:]]['label'] for i in itens if i.startswith('aviso:')]}")
    impacto_regras(obj)


def impacto_regras(obj):
    """Negócios que hoje estão na etapa anterior e ficariam travados ao avançar, por campo."""
    neg = obj["negociacao"]["campos"]
    obrig = {e: [i for i in itens if not i.startswith("aviso:")] for e, (_, itens) in REGRAS.items()}
    sel = []
    for c in set(sum(obrig.values(), [])):
        f = neg[c]
        if f["type"] == "RELATION":
            sel.append(f"{c}Id")
        elif f["type"] == "CURRENCY":
            sel.append(f"{c} {{ amountMicros }}")
        elif f["type"] == "RICH_TEXT":
            sel.append(f"{c} {{ markdown }}")
        else:
            sel.append(c)
    origem = {"PRE_ANALISE_FINALIZADA": "JURIDICO_NO_PIPELINE", "PROPOSTA_ENVIADA": "PRE_ANALISE_FINALIZADA"}

    def vazio(v):
        if isinstance(v, dict):
            return all(x in (None, "") for x in v.values())
        return v in (None, "", [])
    for etapa, de in origem.items():
        negs = todos("negociacoes", "id status " + " ".join(sel), {"status": {"eq": de}})
        cont = {}
        travados = 0
        for n in negs:
            falta = [c for c in obrig[etapa] if vazio(n.get(f"{c}Id") if neg[c]["type"] == "RELATION" else n.get(c))]
            travados += bool(falta)
            for c in falta:
                cont[neg[c]["label"]] = cont.get(neg[c]["label"], 0) + 1
        print(f"   impacto {de} -> {etapa}: {travados}/{len(negs)} negócios ficariam travados hoje; "
              + ", ".join(f"{k} {v}" for k, v in sorted(cont.items(), key=lambda x: -x[1])))


def aplicar_regras(obj):
    exigir_codigo("regras")
    if os.path.exists(registro("regras")):
        sys.exit(f"RECUSADO: já existe {registro('regras')} (rode o desfazer antes).")
    plano_regras(obj)
    atuais = {r["stageValue"]: r for r in regras_atuais()}
    reg = {"ambiente": AMBIENTE, "antes": {e: atuais.get(e) for e in REGRAS}, "criadas": []}
    salvar("regras", reg)
    for etapa, (nome, itens) in REGRAS.items():
        if atuais.get(etapa):
            existentes = list(atuais[etapa].get("requiredFieldNames") or [])
            # Um campo que já travava continua travando (não vira só aviso)
            unidos = existentes + [i for i in itens if i not in existentes
                                   and not (i.startswith("aviso:") and i[6:] in existentes)]
            rest("PATCH", f"/rest/regrasEtapa/{atuais[etapa]['id']}", {"requiredFieldNames": unidos})
        else:
            try:
                r = rest("POST", "/rest/regrasEtapa", {"name": nome, "objectNameSingular": "negociacao",
                                                        "stageFieldName": "status", "stageValue": etapa,
                                                        "requiredFieldNames": itens})
                rid = r["data"]["createRegraEtapa"]["id"]
            except ErroRede:
                time.sleep(5)  # sem resposta: se a regra nasceu, registra para o desfazer
                rid = next((x["id"] for x in regras_atuais() if x["stageValue"] == etapa), None)
                if not rid:
                    raise
            reg["criadas"].append(rid)
        salvar("regras", reg)
    print("APLICADO (regras).")


def desfazer_regras(obj):
    reg = ler_registro("regras")
    for rid in reg["criadas"]:
        try:
            rest("DELETE", f"/rest/regrasEtapa/{rid}")
        except ErroApi as e:
            if not e.nao_encontrado:
                raise
    for etapa, antes in reg["antes"].items():
        if antes:
            rest("PATCH", f"/rest/regrasEtapa/{antes['id']}", {"requiredFieldNames": antes["requiredFieldNames"]})
    arquivar("regras")
    print("DESFEITO (regras).")


# ----------------------------------------------------------------------------- main
def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    obj = objetos()
    for nome in ("negociacao", "analiseJuridica"):
        if nome not in obj:
            sys.exit(f"RECUSADO: objeto {nome} não existe neste ambiente.")
    print(f"código do Resumo no servidor: {'sim' if codigo_no_servidor() else 'NÃO'}")
    if modo == "plano":
        plano_texto(obj)
        plano_campos(obj) if all(obj["analiseJuridica"]["campos"].get(n, {}).get("type") == "TEXT"
                                 for n, _ in TEXTO_ANALISE) else print("\n== campos: depois da etapa texto")
        plano_carga(obj)
        if all(c["name"] in obj["negociacao"]["campos"] for c in CAMPOS_NOVOS):
            plano_layout(obj)
            plano_regras(obj)
        return
    if modo not in ("aplicar", "desfazer") or len(sys.argv) < 3 or sys.argv[2] not in ETAPAS:
        sys.exit("uso: plano | aplicar <etapa> | desfazer <etapa>   (etapas: " + ", ".join(ETAPAS) + ")")
    etapa = sys.argv[2]
    if modo == "aplicar":
        anteriores = ETAPAS[:ETAPAS.index(etapa)]
        sem = [e for e in anteriores if e != "carga" and not os.path.exists(registro(e))
               and not (e == "texto" and all(obj["analiseJuridica"]["campos"][n]["type"] == "TEXT" for n, _ in TEXTO_ANALISE))]
        if sem:
            print(f"(aviso: sem registro das etapas anteriores {sem}; seguindo pelas conferências do estado)")
    else:
        posteriores = [e for e in ETAPAS[ETAPAS.index(etapa) + 1:] if os.path.exists(registro(e))]
        if posteriores:
            sys.exit(f"RECUSADO: desfaça antes as etapas posteriores: {list(reversed(posteriores))}.")
    globals()[f"{modo}_{etapa}"](obj)


if __name__ == "__main__":
    main()
