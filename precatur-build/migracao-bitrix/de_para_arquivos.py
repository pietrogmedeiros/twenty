"""De-para dos campos de arquivo do Bitrix -> tipoDocumento do anexo no Twenty.

Usado pelo script de migração e pela página que o Victor valida. Chave: rótulo do campo no Bitrix
(campos com o mesmo rótulo em formulários diferentes vão para o mesmo tipo). Campo que não está
aqui entra como OUTRO, com o rótulo do Bitrix no nome do arquivo.
"""
import re
import unicodedata

TIPOS = {
    "PROCESSO": "Processo",
    "PROCESSO_PRECATORIO": "Processo de precatório",
    "DOCUMENTO_PESSOAL": "Documento pessoal (RG/CNH/CPF)",
    "COMPROVANTE_RESIDENCIA": "Comprovante de residência",
    "CERTIDAO_CIVIL": "Certidão de casamento/nascimento",
    "CERTIDAO": "Certidão (fiscal/judicial)",
    "OFICIO_REQUISITORIO": "Ofício requisitório",
    "SENTENCA_ACORDAO": "Sentença / acórdão",
    "DECISAO_HOMOLOGACAO": "Decisão de homologação",
    "CALCULO": "Cálculo",
    "CONTRATO_HONORARIOS": "Contrato de honorários",
    "CONTRATO_CESSAO": "Contrato / escritura de cessão",
    "PETICAO": "Petição",
    "COMPROVANTE_PAGAMENTO": "Comprovante de pagamento",
    "DADOS_BANCARIOS": "Dados bancários",
    "PARECER_JURIDICO": "Parecer jurídico",
    "OUTRO": "Outro",
}

# (padrão no rótulo normalizado, tipo, precisa confirmar?)
REGRAS = [
    (r"documentos cedentes", "DOCUMENTO_PESSOAL", True),  # pacote: RG, certidão, residência e conta num campo só
    # "Anexo - Processo" e a íntegra do cumprimento de sentença são os AUTOS do processo (pré-análise) — antes da regra de sentença;
    # só o que é do precatório vai para "Processo de precatório" (Victor, 09/12/2026). Antes desta regra,
    # 3.011 anexos do "Anexo - Processo" entraram como PROCESSO_PRECATORIO na migração.
    (r"^anexo processo$|cumprimento de sentenca", "PROCESSO", False),
    (r"sentenca|acordao", "SENTENCA_ACORDAO", False),
    (r"certidoes negativas|^anexo cnd$", "CERTIDAO", False),
    (r"certidao de (casamento|nascimento)", "CERTIDAO_CIVIL", False),
    (r"identidade|cnh|rg, cpf", "DOCUMENTO_PESSOAL", False),
    (r"comprovante de (residencia|endereco)", "COMPROVANTE_RESIDENCIA", False),
    (r"calculo", "CALCULO", False),
    (r"oficio", "OFICIO_REQUISITORIO", False),
    (r"processo|precatorio", "PROCESSO_PRECATORIO", False),
    (r"honorarios", "CONTRATO_HONORARIOS", False),
    (r"minuta|contrato|escritura|traslado", "CONTRATO_CESSAO", False),
    (r"decisao homologatoria", "DECISAO_HOMOLOGACAO", False),
    (r"peticao", "PETICAO", False),
    (r"protocolo", "PETICAO", True),
    (r"comprovante (de )?pagamento", "COMPROVANTE_PAGAMENTO", False),
    (r"paper", "COMPROVANTE_PAGAMENTO", True),
    (r"dados bancarios", "DADOS_BANCARIOS", True),
    (r"parecer", "PARECER_JURIDICO", True),
    (r"pendencias|informativo cessao", "OUTRO", False),
]


def normalizar(rotulo):
    t = unicodedata.normalize("NFKD", rotulo or "").encode("ascii", "ignore").decode().lower()
    t = re.sub(r"^\s*\d+\.\s*", "", t)          # "3. Anexo ..." -> "anexo ..."
    t = re.sub(r"\s*-\s*", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def tipo_do_campo(rotulo):
    """(tipo, confirmar) para o rótulo de um campo de arquivo do Bitrix."""
    n = normalizar(rotulo)
    for padrao, tipo, confirmar in REGRAS:
        if re.search(padrao, n):
            return tipo, confirmar
    return "OUTRO", True
