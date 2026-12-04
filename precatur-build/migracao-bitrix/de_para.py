"""De-para Bitrix -> Twenty: etapas, motivos de perda, campos e conversores.

Fonte da verdade do fluxograma validado com o Victor (https://claude.ai/artifact/8fRUs2qBaEZAxtzGh3SodJ).
Só o funil 0 (Pipeline padrão) vai para o workspace principal; o funil 1 (Filial Salvador) vai para o
workspace da filial; os demais (USS, BNN, Vendas, Parceiros) ficam fora.
"""
import re
import unicodedata
from datetime import datetime, timezone

FUNIL_PRINCIPAL = "0"
FUNIL_SALVADOR = "1"

# Campos do negócio no Bitrix (funil principal)
UF = {
    "nome": "UF_CRM_1769029110822",
    "cpf": "UF_CRM_1769029151931",
    "telefone": "UF_CRM_1769029332435",
    "origem": "UF_CRM_1769029307235",
    "ente": "UF_CRM_1769029263875",
    "processo": "UF_CRM_1769029199756",
    "precatorio": "UF_CRM_1769029222658",
    "valor_oficio": "UF_CRM_1769029177954",
    "regime": "UF_CRM_1769029452050",
    "natureza": "UF_CRM_1769029436243",
    "ano_pagador": "UF_CRM_1769029631690",
    "ano_orcamentario": "UF_CRM_1769029511210",
    "calculo_atualizado": "UF_CRM_1769608301759",
    "honorarios_pct": "UF_CRM_1769029890257",
    "advogado_analise": "UF_CRM_ADVOGADO_ANALISE",
    "numero_oficio": "UF_CRM_1769029843593",
    "advogado_cedente": "UF_CRM_1769029399346",
    "uf_precatorio": "UF_CRM_1763044523865",
    "obs_pre_analise": "UF_CRM_1763047843302",
    "motivo_perda": "UF_CRM_1783433443784",
    "previsao_pgto": "UF_CRM_PREVISAO_PGTO_ALFRED",
    "proposta_inicial": "UF_CRM_1769087212986",
    "aceite": "UF_CRM_1769087545936",
    "contra_proposta": "UF_CRM_1769087361113",
    "consideracoes_comercial": "UF_CRM_1769088057886",
    "cessionario": "UF_CRM_1769536322011",
    "valor_cedente": "UF_CRM_1769088743581",
    "percentual_desembolso": "UF_CRM_1769088927156",
    "valor_desembolso": "UF_CRM_1769088776995",
    "valor_comissao": "UF_CRM_1769088763589",
    "confirmacao_diretor": "UF_CRM_1769089002307",
    "consideracoes_juridico": "UF_CRM_1770751606505",
}

# Motivo da perda: valor do SELECT novo em negociacao.motivoPerda
MOTIVOS = [
    ("OFERTA_RECUSADA", "Oferta recusada", "red"),
    ("SEM_RESPOSTA", "Sem resposta", "gray"),
    ("PAROU_DE_RESPONDER", "Parou de responder", "gray"),
    ("PROPOSTA_BAIXA", "Proposta baixa", "orange"),
    ("HERDEIROS_NAO_QUISERAM", "Herdeiros não quiseram", "orange"),
    ("PREFERE_AGUARDAR", "Prefere aguardar", "yellow"),
    ("STAND_BY_RECALL", "Stand by recall", "yellow"),
    ("MERCADO_NAO_ATENDIDO", "Mercado não atendido", "purple"),
    ("RECUSADO_INTERNAMENTE", "Recusado internamente", "purple"),
    ("ANALISE_RECUSADA", "Análise jurídica recusada", "red"),
    ("NAO_TEM_PRECATORIO", "Não tem precatório", "sky"),
    ("VALOR_BAIXO", "Precatório com valor baixo", "sky"),
    ("DESQUALIFICADO_IA", "Desqualificado por IA", "blue"),
    ("JA_VENDEU", "Já vendeu o precatório", "turquoise"),
    ("JA_FOI_PAGO", "Já foi pago", "turquoise"),
    ("DUPLICADO", "Card duplicado / criado errado", "gray"),
    ("DIREITO_CREDITORIO", "Direito creditório (revisitar)", "green"),
    ("SINDI_SAUDE", "Sindi Saúde", "green"),
]

# Campo "Motivo de Perda" do Bitrix (lista) -> motivo
MOTIVO_DO_CAMPO = {
    "569": "SEM_RESPOSTA", "571": "PROPOSTA_BAIXA", "573": "HERDEIROS_NAO_QUISERAM", "575": "PREFERE_AGUARDAR",
    "577": "MERCADO_NAO_ATENDIDO", "579": "RECUSADO_INTERNAMENTE", "581": "NAO_TEM_PRECATORIO", "583": "VALOR_BAIXO",
    "585": "DESQUALIFICADO_IA", "587": "PAROU_DE_RESPONDER", "599": "JA_VENDEU", "603": "JA_FOI_PAGO",
    "605": "DUPLICADO", "607": "DIREITO_CREDITORIO",
}

# Etapa do Bitrix (funil 0) -> destino.
#   status: negociacao.status | analise: analiseJuridica.status (None = sem análise)
#   decisao: negociacao.decisaoJuridica | motivo: motivo da perda | tag: tag extra
#   pos: etapa do Acompanhamento pós-compra | pago: pagamento ao cedente já pago
ETAPAS = {
    "NEW": {"status": "NOVO_LEAD"},
    "UC_0RPPPU": {"status": "QUALIFICACAO"},
    "UC_VIAB_ENTE": {"status": "VIABILIDADE_ENTE"},
    "UC_ODARI8": {"status": "STAND_BY"},
    "UC_8AHJK3": {"status": "PERDIDO", "motivo": "SINDI_SAUDE"},
    "PREPAYMENT_INVOICE": {"status": "JURIDICO_NO_PIPELINE", "analise": "PRE_ANALISE_AUTOMATICA", "decisao": "AGUARDANDO", "esfera": "FEDERAL"},
    "UC_7JNZN4": {"status": "JURIDICO_NO_PIPELINE", "analise": "PRE_ANALISE_AUTOMATICA", "decisao": "AGUARDANDO", "esfera": "ESTADUAL"},
    "UC_G9015T": {"status": "JURIDICO_NO_PIPELINE", "analise": "PRE_ANALISE_AUTOMATICA", "decisao": "AGUARDANDO", "esfera": "MUNICIPAL"},
    "UC_K2AH4V": {"status": "JURIDICO_NO_PIPELINE", "analise": "PRE_ANALISE_FINALIZADA", "decisao": "PRE_ANALISE_FINALIZADA"},
    "FINAL_INVOICE": {"status": "PROPOSTA_ENVIADA", "analise": "PRE_ANALISE_FINALIZADA", "decisao": "PRE_ANALISE_FINALIZADA"},
    "UC_HUF04H": {"status": "EM_NEGOCIACAO", "analise": "DUE", "decisao": "AGUARDANDO_DUE", "aceite": True},
    "UC_GQF67J": {"status": "EM_NEGOCIACAO", "analise": "DUE", "decisao": "AGUARDANDO_DUE", "aceite": True},
    "UC_FXBSMR": {"status": "EM_NEGOCIACAO", "analise": "DUE", "decisao": "AGUARDANDO_DUE", "aceite": True},
    "EXECUTING": {"status": "EM_NEGOCIACAO", "analise": "ANALISE_DEFINITIVA", "decisao": "AGUARDANDO_ANALISE_DEFINITIVA", "aceite": True},
    "LOSE": {"status": "EM_NEGOCIACAO", "analise": "ANALISE_DEFINITIVA", "decisao": "AGUARDANDO_ANALISE_DEFINITIVA", "aceite": True},
    # Fechamento: ainda em negociação, com a análise definitiva em andamento (Victor, 03/12)
    "UC_OBRMF1": {"status": "EM_NEGOCIACAO", "analise": "ANALISE_DEFINITIVA", "decisao": "AGUARDANDO_ANALISE_DEFINITIVA", "aceite": True},
    # Cessão e pagamento: pagamento ao cedente ainda previsto (Victor, 03/12)
    "APOLOGY": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PREVISTO"},
    "UC_FW1XQ5": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PAGO", "pos": "PETICIONAR_CESSAO"},
    "UC_23KRLP": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PAGO", "pos": "AGUARDANDO_HOMOLOGACAO"},
    "UC_PXIH10": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PAGO", "pos": "AGUARDANDO_PAGAMENTO"},
    "UC_JLH94C": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PAGO", "pos": "CEDIDO_A_TERCEIRO"},
    "UC_83VOGM": {"status": "FECHADO", "analise": "APROVADO", "decisao": "APROVADO", "aceite": True, "pagamento": "PAGO", "pos": "CEDIDO_A_TERCEIRO", "cessionario": "Road Capital"},
    "WON": {"status": "PERDIDO", "motivo": "OFERTA_RECUSADA"},
    "UC_5RHV1W": {"status": "PERDIDO", "motivo": "ANALISE_RECUSADA", "analise": "REPROVADO", "decisao": "REPROVADO"},
    "1": {"status": "PERDIDO", "motivo": "SEM_RESPOSTA"},
    "2": {"status": "PERDIDO", "motivo": "PROPOSTA_BAIXA"},
    "3": {"status": "PERDIDO", "motivo": "HERDEIROS_NAO_QUISERAM"},
    "4": {"status": "PERDIDO", "motivo": "PREFERE_AGUARDAR"},
    "5": {"status": "PERDIDO", "motivo": "MERCADO_NAO_ATENDIDO"},
    "6": {"status": "PERDIDO", "motivo": "RECUSADO_INTERNAMENTE"},
    "7": {"status": "PERDIDO", "motivo": "NAO_TEM_PRECATORIO"},
    "8": {"status": "PERDIDO", "motivo": "VALOR_BAIXO"},
    "9": {"status": "PERDIDO", "motivo": "DESQUALIFICADO_IA"},
    "10": {"status": "PERDIDO", "motivo": "PAROU_DE_RESPONDER"},
    "11": {"status": "PERDIDO", "motivo": "STAND_BY_RECALL"},
}

# Fase geral do precatório conforme o destino do negócio
def fase_geral(destino):
    s = destino["status"]
    if s == "PERDIDO":
        return "DESCARTADO"
    if s in ("VIABILIDADE_ENTE", "NOVO_LEAD", "QUALIFICACAO", "PROPOSTA_ENVIADA", "STAND_BY"):
        return "COMERCIAL"
    if s in ("JURIDICO_NO_PIPELINE", "EM_NEGOCIACAO"):
        return "JURIDICO"
    if destino.get("pos") == "CEDIDO_A_TERCEIRO":
        return "CONCLUIDO"
    return "ADMINISTRATIVO"


# Stand by virou etapa própria e Sindi Saúde virou motivo de perda (decisão do Victor, 03/12)
TAGS_NOVAS = []
# (valor, rótulo, cor, posição): None = no fim; 0 = antes de Novo Lead
ETAPAS_NOVAS = [("STAND_BY", "Stand by", "yellow", None), ("VIABILIDADE_ENTE", "Viabilidade do ente", "sky", 0)]
MOTIVOS_NOVOS = [("SINDI_SAUDE", "Sindi Saúde", "green")]
TIPOS_DOC_NOVOS = [("DADOS_BANCARIOS", "Dados bancários", "green"), ("PARECER_JURIDICO", "Parecer jurídico", "purple")]


# ---------- conversores ----------
def texto(v):
    if v is None or v is False:
        return None
    if isinstance(v, list):
        v = ", ".join(str(x) for x in v if x not in (None, ""))
    v = str(v).strip()
    return v if v and v not in ("-", "--") else None


def digitos(v):
    return re.sub(r"\D", "", str(v or ""))


def numero_br(v):
    """'R$ 151.448,94 (Atualizado...)' / '758789.57|BRL' / '22,71' / '38.46%' -> float."""
    if v in (None, "", False):
        return None
    s = str(v).split("|")[0].strip()
    m = re.search(r"-?\d[\d.,]*", s)
    if not m:
        return None
    t = m.group(0).rstrip(".,")
    if "," in t and "." in t:
        t = t.replace(".", "").replace(",", ".") if t.rfind(",") > t.rfind(".") else t.replace(",", "")
    elif "," in t:
        t = t.replace(".", "").replace(",", ".")
    elif t.count(".") > 1:
        t = t.replace(".", "")
    elif "." in t and "|" not in str(v) and len(t.split(".")[1]) == 3:
        t = t.replace(".", "")  # '174.157' sem centavos = milhar
    try:
        return float(t)
    except ValueError:
        return None


def moeda(v):
    n = numero_br(v)
    if n is None or n <= 0:
        return None
    return {"amountMicros": int(round(n * 1_000_000)), "currencyCode": "BRL"}


def ano(v):
    m = re.search(r"\b(19|20)\d{2}\b", str(v or ""))
    return int(m.group(0)) if m else None


def data_hora(v):
    """ISO do Bitrix com fuso -> ISO UTC."""
    if not v:
        return None
    try:
        return datetime.fromisoformat(str(v)).astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    except ValueError:
        return None


def data(v):
    d = data_hora(v)
    return d[:10] if d else None


def sim_nao(v):
    t = normalizar(texto(v) or "")
    if t in ("sim", "s", "yes", "y", "1", "true"):
        return True
    if t in ("nao", "n", "no", "0", "false"):
        return False
    return None


def normalizar(t):
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", t).strip()


def natureza(v):
    t = normalizar(v)
    if not t:
        return None
    return "ALIMENTAR" if "aliment" in t else "COMUM"


def tribunal(processo):
    m = re.search(r"\d{7}-?\d{2}\.?\d{4}\.?(\d)\.?\d{2}\.?\d{4}", str(processo or ""))
    if not m:
        return None
    return {"4": "TRF", "5": "TRT", "8": "TJ"}.get(m.group(1))


def canal_origem(origem):
    t = normalizar(origem)
    if not t:
        return None
    if "indica" in t:
        return "INDICACAO"
    if "parceir" in t or "advog" in t:
        return "ADVOGADO_PARCEIRO"
    if "callix" in t or "sdr" in t or "prospec" in t:
        return "PROSPECCAO_ATIVA"
    if any(p in t for p in ("whats", "marketing", "chatwoot", "iara", "site", "instagram", "evento", "summit", "inbound")):
        return "INBOUND"
    return "OUTRO"


def telefone(v):
    d = digitos(v)
    if len(d) in (12, 13) and d.startswith("55"):
        d = d[2:]
    if len(d) not in (10, 11):
        return None
    return {"primaryPhoneNumber": d, "primaryPhoneCountryCode": "BR", "primaryPhoneCallingCode": "+55"}


def email(v):
    v = texto(v)
    return v.lower() if v and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v) else None


def nome_pessoa(completo):
    partes = (texto(completo) or "").split()
    if not partes:
        return {"firstName": "Sem nome", "lastName": ""}
    return {"firstName": partes[0].title() if partes[0].isupper() else partes[0],
            "lastName": " ".join(p.title() if p.isupper() else p for p in partes[1:])}


def bbcode_para_markdown(t):
    t = str(t or "")
    t = re.sub(r"\[USER=\d+\](.*?)\[/USER\]", r"@\1", t, flags=re.S | re.I)
    t = re.sub(r"\[URL=([^\]]+)\](.*?)\[/URL\]", r"[\2](\1)", t, flags=re.S | re.I)
    t = re.sub(r"\[B\](.*?)\[/B\]", r"**\1**", t, flags=re.S | re.I)
    t = re.sub(r"\[I\](.*?)\[/I\]", r"*\1*", t, flags=re.S | re.I)
    t = re.sub(r"\[/?[A-Z]+(=[^\]]*)?\]", "", t, flags=re.I)
    return t.strip()


# ---------- Filial Salvador (workspace próprio, objeto oportunidadeSalvador) ----------
UF_SALVADOR = {
    "nome": "UF_CRM_1776349938687", "cpf": "UF_CRM_1776356962045", "ente": "UF_CRM_1776357115926",
    "origem": "UF_CRM_1776357143019", "precatorio": "UF_CRM_1776357090513", "processo": "UF_CRM_1776357067118",
    "valor_oficio": "UF_CRM_1776357026014", "proposta_inicial": "UF_CRM_1776361563020",
    "contra_proposta": "UF_CRM_1776361587098", "valor_cedente": "UF_CRM_1776366481489",
    "percentual_desembolso": "UF_CRM_1776366548201", "telefone": "UF_CRM_1776357159117",
    "consideracoes": "UF_CRM_1776366307514",
}
ETAPAS_SALVADOR = {
    "C1:PREPARATION": "URGENTE", "C1:NEW": "SDR", "C1:UC_9B5RRU": "PENDENCIAS", "C1:PREPAYMENT_INVOICE": "PRE_ANALISE",
    "C1:FINAL_INVOICE": "NEGOCIACAO_PREVIA", "C1:EXECUTING": "ANALISE_DEFINITIVA", "C1:UC_XVOGDO": "NEGOCIACAO_DEFINITIVA",
    "C1:UC_FJ3VLF": "DOCUMENTACAO", "C1:UC_9RN4OG": "CESSAO_PAGAMENTO", "C1:UC_B44H1Z": "PETICIONAMENTO",
    "C1:UC_QC8DYY": "AGUARDANDO_HOMOLOGACAO", "C1:UC_IAUFGF": "ANALISE_RECUSADA",
    "C1:WON": "CESSAO_PAGAMENTO", "C1:LOSE": "ANALISE_RECUSADA", "C1:APOLOGY": "DOCUMENTACAO",
}


def canal_salvador(origem):
    t = normalizar(origem)
    if not t:
        return None
    for chave, valor in (("indica", "INDICACAO"), ("site", "SITE"), ("whats", "WHATSAPP"), ("telefon", "TELEFONE"),
                         ("callix", "TELEFONE"), ("evento", "EVENTO"), ("summit", "EVENTO"), ("parceir", "PARCEIRO")):
        if chave in t:
            return valor
    return "OUTRO"
