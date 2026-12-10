"""Organiza o painel do card em SEÇÕES e encurta rótulos. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

Uso:
  python -I twenty_local_secoes.py plano    [objeto|todos]
  python -I twenty_local_secoes.py aplicar  [objeto|todos]
  python -I twenty_local_secoes.py desfazer [objeto|todos]   # volta ao estado ORIGINAL (backup mais antigo)
Objetos: negociacao, analiseJuridica, acompanhamentoPosCompra.
Ambiente: --ambiente local|hml|prd; fora do local, gravar exige --sim.
"""
import glob
import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

OBJETOS = {
    "negociacao": {
        "secoes": [
            ("Resumo", ["status", "tags", "responsavelComercial", "advogadoJuridico", "valorOfertado", "followUpStatus", "followUpProximoEm"]),
            # 08/12: "Perda" à vista (antes os dois ficavam no grupo oculto). A regra "Negociação → Perdido"
            # exige o motivo (regrasEtapa, criada direto no PRD em 08/12; ver README item 23)
            ("Perda", ["motivoPerda", "detalhePerda"]),
            # 07/12: canal (por onde veio) + origem do lead (quem trouxe; twenty_local_origem_lead.py) e o ID
            # externo do Bitrix (twenty_local_campos_bitrix_extra.py) — rodar os dois antes
            ("Identificação", ["cedente", "nomeCedente", "cpfCnpjCedente", "telefone", "canalOrigem", "origemLead", "idExterno"]),
            ("Precatório", ["precatorio", "numeroPrecatorio", "numeroProcesso", "enteDevedor", "valorOficio", "direitosCreditorios", "analisesJuridicas", "decisaoJuridica", "pagamentos", "posCompra"]),
            ("Valores da proposta", ["propostaInicial", "contraProposta", "valorCedente", "valorAquisicaoReal", "percentualDesembolso", "valorDesembolso", "valorComissao", "desagioPercentual", "margemLucroEsperado"]),
            ("Datas", ["dataProposta", "dataFechamento", "entrouNaEtapaEm"]),
            ("Follow-up", ["followUpEnviados", "followUpIniciadoEm"]),
            # 07/12: "resposta" desativado (twenty_local_campos_desativados_0712.py)
            ("Cessão e aceite", ["cessionario", "aceite", "confirmacaoDiretorComercial", "informativoCessao"]),
            ("Documentos pessoais", ["identidadeCnh", "comprovanteResidencia", "certidaoCasamentoNascimento", "estadoCivil", "regimeDeBens", "dadosBancarios"]),
            ("Situação do crédito", ["creditoEmAnalise", "creditoOutroInteressado", "escopoEspolio", "herdeirosEnvolvidos"]),
            ("Textos", ["contextoCaptacao", "consideracoes", "observacoes"]),
        ],
        "renomear": {
            "certidaoCasamentoNascimento": "Certidão civil", "confirmacaoDiretorComercial": "Confirmação diretor",
            "contraProposta": "Contraproposta", "comprovanteResidencia": "Comp. residência",
            "herdeirosEnvolvidos": "Herdeiros envolvidos",
        },
    },
    "analiseJuridica": {
        "secoes": [
            # 07/12: "previsaoPagamentoAno" (Previsão Alfred) foi para "Precatório e processo"; "risco" saiu
            # (todas no padrão "Médio"; ver twenty_local_analise_ajustes_0712.py para o cartão do Kanban)
            # "valorLiquidoEstimado" desativado (duplicava o líquido da pré-análise; twenty_local_analise_ajustes_0712.py)
            ("Resumo", ["status", "advogadoResponsavel"]),
            ("Vínculos e datas", ["dataAnalise", "entrouNaEtapaEm", "precatorio", "negociacao", "direitosCreditorios"]),
            # 07/12: saíram "protocolo" (vazio; o dado fica no Processo Administrativo), "indiceCorrecao"
            # (a pré-análise extrai do processo) e "honorariosDestacados" (o honorário em R$ agora é um só:
            # honorariosContratuaisValor, calculado pelo sistema; rodar antes o twenty_local_honorarios.py,
            # que cria esse campo e desativa o antigo calculoHonorarios). Ficam ocultos.
            # Também saíram "transitoRecurso" (todas com o padrão "Recurso pendente") e "retencaoIr" (vazio).
            ("Precatório e processo", ["natureza", "regime", "numeroOficio", "varaComarcaOrigem", "anoOrcamentario", "previsaoPagamentoAno", "temasStfStj"]),
            # "desagioAplicado" saiu: deságio é do Comercial (negociação). A regra da Pré-análise finalizada
            # deixa de exigi-lo (twenty_local_analise_ajustes_0712.py) — aplicar a regra ANTES destas seções.
            ("Valores e cálculos", ["calculoAtualizadoValor", "honorariosContratuaisPercentual", "honorariosContratuaisValor"]),
            ("Riscos e restrições", ["temPenhoraBloqueio", "valorPenhorado", "cessoesAnteriores", "contratoCessao", "dividasExecucoes", "locaisResidenciaAnteriores"]),
            # "Peças do processo" saiu (07/12): as peças agora são conferidas na aba Arquivos (bloco
            # Jurídico · Pré-análise). Os campos situacao* continuam existindo, só ficam ocultos.
            ("Certidões", ["situacaoCertidaoUniao", "situacaoCertidaoEstaduais", "situacaoCertidaoMunicipais", "situacaoCertidaoTrabalhistas", "situacaoCertidaoJusticaFederal", "situacaoCertidaoJusticaEstadual1Grau", "situacaoCertidaoJusticaEstadual2Grau"]),
            ("Cobrança de documentos", ["cobrancaDocumentos", "cobrancaDocumentosEnviadas", "cobrancaDocumentosUltimaEm"]),
            ("Parecer e pendências", ["parecerJuridico", "pendenciasProvidenciar", "observacoesPreAnalise", "relatorioPreAnalise"]),
        ],
        "renomear": {
            "transitoRecurso": "Trânsito / recurso", "anoOrcamentario": "Ano orçamentário",
            "dataAnalise": "Data pré-análise",
            "previsaoPagamentoAno": "Previsão Alfred", "calculoAtualizadoValor": "Valor líquido (pré-análise)",
            "honorariosContratuaisPercentual": "Honorários contr. %", "observacoesPreAnalise": "Obs. pré-análise",
            "pendenciasProvidenciar": "Pendências", "situacaoSentenca": "Sentença / acórdão",
            "situacaoCalculoHomologado": "Cálculo homologado", "situacaoDecisaoHomologacao": "Decisão homologação",
            "situacaoOficioRequisitorio": "Ofício requisitório", "situacaoContratoHonorarios": "Contrato honorários",
            "situacaoCertidaoJusticaEstadual1Grau": "Just. Estadual 1º grau",
            "situacaoCertidaoJusticaEstadual2Grau": "Just. Estadual 2º grau",
            "situacaoCertidaoJusticaFederal": "Justiça Federal",
            "locaisResidenciaAnteriores": "Locais de residência", "dividasExecucoes": "Dívidas e penhoras",
            "relatorioPreAnalise": "Relatório pré-análise", "temasStfStj": "Temas STF/STJ",
        },
    },
    "acompanhamentoPosCompra": {
        "secoes": [
            ("Resumo", ["etapa", "proximoPrazo", "proximoPrazoDescricao", "previsaoPagamento", "valorRecebido"]),
            ("Acompanhamento", ["entrouNaEtapaEm", "responsavelJuridico", "precatorio", "negociacao", "pagamento"]),
            ("Prazos e intimações", ["ultimaIntimacaoEm", "ultimaIntimacao"]),
            ("Conferência e impugnação", ["situacaoConferenciaCalculos", "situacaoImpugnacao"]),
            ("Pagamento do precatório", ["alertasPagamentoEnviados", "dataRecebimento"]),
            ("Nova cessão", ["novoCessionario", "dataNovaCessao", "valorNovaCessao"]),
            ("Observações", ["observacoes"]),
        ],
        "renomear": {
            "proximoPrazoDescricao": "O que vence", "alertasPagamentoEnviados": "Alertas enviados",
            "situacaoConferenciaCalculos": "Conferência cálculos",
        },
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
        return {"errors": [e.read().decode()[:500]]}


def estado(obj):
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:500}) { edges { node { id name label description } } } } } } }')
    o = [e["node"] for e in r["data"]["objects"]["edges"] if e["node"]["nameSingular"] == obj][0]
    campos = {f["node"]["name"]: f["node"] for f in o["fields"]["edges"]}
    r = gql("{ getViews { id type objectMetadataId viewFieldGroups { id name position isVisible } viewFields { id fieldMetadataId position isVisible viewFieldGroupId } } }")
    if "errors" in r:
        sys.exit("ERRO getViews: " + str(r["errors"])[:400])
    vistas = {x["id"]: x for x in r["data"]["getViews"] if x["objectMetadataId"] == o["id"] and x["type"] == "FIELDS_WIDGET"}
    # O id do widget muda de um ambiente para outro: acha o widget de campos da página do registro
    # que aponta para uma dessas visões.
    r = gql('query($o:String!){ getPageLayouts(objectMetadataId:$o, pageLayoutType: RECORD_PAGE) '
            '{ id tabs { id title widgets { id type configuration { ... on FieldsConfiguration { viewId } } } } } }', {"o": o["id"]})
    if "errors" in r:
        sys.exit("ERRO getPageLayouts: " + str(r["errors"])[:400])
    achados = [(w["id"], w["configuration"]["viewId"]) for lay in r["data"]["getPageLayouts"] for t in lay["tabs"]
               for w in t["widgets"] if (w.get("configuration") or {}).get("viewId") in vistas]
    if len(achados) != 1:
        sys.exit(f"{obj}: esperava 1 widget de campos ligado a uma visão FIELDS_WIDGET, achei {len(achados)}: {achados}")
    widget_id, view_id = achados[0]
    return campos, vistas[view_id], widget_id


def montar(secoes, campos, view):
    vf_por_campo = {vf["fieldMetadataId"]: vf for vf in view["viewFields"]}
    faltando, grupos, usados = [], [], set()
    for pos, (nome, lista) in enumerate(secoes):
        fs = []
        for i, n in enumerate(lista):
            c = campos.get(n)
            if not c or c["id"] not in vf_por_campo:
                faltando.append(n)
                continue
            usados.add(c["id"])
            fs.append({"viewFieldId": vf_por_campo[c["id"]]["id"], "fieldMetadataId": c["id"], "isVisible": True, "position": float(i)})
        grupos.append({"id": str(uuid.uuid4()), "name": nome, "position": float(pos), "isVisible": True, "fields": fs})
    soltos, nomes_soltos = [], []
    for i, (fid, vf) in enumerate(vf_por_campo.items()):
        if fid in usados:
            continue
        nome = next((k for k, c in campos.items() if c["id"] == fid), "?")
        nomes_soltos.append(nome)
        soltos.append({"viewFieldId": vf["id"], "fieldMetadataId": fid, "isVisible": False, "position": float(i)})
    return grupos, soltos, nomes_soltos, faltando


def backups(obj):
    pad = f"local_antes_{obj}_*.json"
    fs = sorted(glob.glob(os.path.join(PASTA_BACKUP, pad)))
    if obj == "negociacao":  # backups antigos, sem o nome do objeto no arquivo
        fs = sorted(glob.glob(os.path.join(PASTA_BACKUP, "local_antes_2*.json"))) + fs
    return fs


def processa(obj, modo):
    conf = OBJETOS[obj]
    campos, view, widget_id = estado(obj)
    print("  widget de campos:", widget_id)
    print(f"\n=== {obj} ===")
    if modo == "desfazer":
        fs = backups(obj)
        if not fs:
            print("sem backup; nada a desfazer"); return
        ant = json.load(open(fs[0], encoding="utf-8"))  # o mais antigo = original
        for n, d in ant["rotulos"].items():
            r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                    {"i": {"id": campos[n]["id"], "update": {"label": d["label"], "description": d["description"]}}})
            print("  rótulo", n, "->", d["label"], "ERRO" if "errors" in r else "ok")
        # restaura posições/visibilidade (sem grupos): "fields" sem "groups"
        vfs = ant["view"]["viewFields"]
        r = gql("mutation($i: UpsertFieldsWidgetInput!){ upsertFieldsWidget(input:$i){ __typename } }",
                {"i": {"widgetId": widget_id, "fields": [
                    {"viewFieldId": x["id"], "fieldMetadataId": x["fieldMetadataId"], "isVisible": x["isVisible"], "position": x["position"]} for x in vfs]}})
        print("  layout restaurado a partir de", os.path.basename(fs[0]), "ERRO " + str(r["errors"])[:300] if "errors" in r else "ok")
        return
    grupos, soltos, nomes_soltos, faltando = montar(conf["secoes"], campos, view)
    print("  seções:", [(g["name"], len(g["fields"])) for g in grupos])
    print("  fora das seções (vão para o grupo oculto 'Sistema'):", nomes_soltos)
    print("  faltando (nome não achado):", faltando)
    ren = {n: novo for n, novo in conf["renomear"].items() if n in campos}
    sem = [n for n in conf["renomear"] if n not in campos]
    if sem:
        print("  renomear: campos inexistentes:", sem)
    for n, novo in ren.items():
        print(f"  renomear {n}: {campos[n]['label']!r} -> {novo!r}")
    if modo != "aplicar":
        return
    if faltando or sem:
        sys.exit("há campos faltando; não aplico")
    ant = {"quando": datetime.now().isoformat(timespec="seconds"), "view": view,
           "rotulos": {n: {"label": campos[n]["label"], "description": campos[n]["description"]} for n in ren}}
    arq = os.path.join(PASTA_BACKUP, f"local_antes_{obj}_{datetime.now():%Y%m%d_%H%M%S}.json")
    json.dump(ant, open(arq, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("  estado anterior salvo em", os.path.basename(arq))
    for n, novo in ren.items():
        if campos[n]["label"] == novo:
            continue
        desc = campos[n]["description"] or f"Nome original: {campos[n]['label']}"
        r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id label } }",
                {"i": {"id": campos[n]["id"], "update": {"label": novo, "description": desc}}})
        if "errors" in r:
            print("  ERRO rótulo", n, str(r["errors"])[:300])
    if soltos:
        grupos.append({"id": str(uuid.uuid4()), "name": "Sistema", "position": 99.0, "isVisible": False, "fields": soltos})
    r = gql("mutation($i: UpsertFieldsWidgetInput!){ upsertFieldsWidget(input:$i){ __typename } }",
            {"i": {"widgetId": widget_id, "groups": grupos}})
    print("  seções:", "ERRO " + str(r["errors"])[:500] if "errors" in r else "aplicadas")


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    alvo = sys.argv[2] if len(sys.argv) > 2 else "todos"
    objs = list(OBJETOS) if alvo == "todos" else [alvo]
    for o in objs:
        processa(o, modo)


if __name__ == "__main__":
    main()
