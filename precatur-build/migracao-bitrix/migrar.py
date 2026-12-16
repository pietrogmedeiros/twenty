"""Migração Bitrix24 -> Twenty (workspace principal). Retomável, em lotes, com a tela /migracao.

Uso (sempre /usr/bin/python3 -I, pasta migracao-bitrix):
  migrar.py plano    --ambiente hml|prd                 lê o Bitrix e mostra o que vai para onde (não grava)
  migrar.py preparar --ambiente hml|prd --sim           cria campos/opções novos no Twenty (idempotente)
  migrar.py negocios --ambiente hml|prd --sim [--limite N] [--lote 50]
                                                        negócios, pessoas, entes, precatórios, análises,
                                                        pagamentos, pós-compra, comentários, ligações, tarefas
  migrar.py status   --ambiente hml|prd                 o que já foi migrado (pelo arquivo de estado)
  migrar.py limpar   --ambiente hml --sim               apaga tudo que a migração criou (só HML)

Os arquivos (anexos dos campos e dos comentários) vão em outro passo: migrar_arquivos.py.
O estado fica em saida/estado_<ambiente>.json: rodar de novo continua de onde parou e não duplica.
Durante a gravação o modo migração fica ligado (automações e travas Precatur pausadas) e é renovado a
cada lote; no fim é desligado.
"""
import json
import os
import sys
import time
import urllib.parse
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, "..", "jornada-lead-local"))

# --limite e --lote saem do argv antes do _ambiente ler o modo
def _opcao(nome, padrao):
    if nome in sys.argv:
        i = sys.argv.index(nome)
        valor = int(sys.argv[i + 1])
        del sys.argv[i:i + 2]
        return valor
    return padrao


LIMITE = _opcao("--limite", None)
AMOSTRA = "--amostra" in sys.argv  # teste: até 3 negócios de cada etapa, em vez dos primeiros
if AMOSTRA:
    sys.argv.remove("--amostra")
TAMANHO_LOTE = _opcao("--lote", 50)

from _ambiente import carregar  # noqa: E402
import descobrir as bx  # noqa: E402  (cliente do Bitrix: chamar, listar_por_id, lote_de_comandos)
import modo_migracao  # noqa: E402
from de_para import (ETAPAS, ETAPAS_SALVADOR, FUNIL_SALVADOR, UF_SALVADOR, canal_salvador, FUNIL_PRINCIPAL, MOTIVO_DO_CAMPO, MOTIVOS, MOTIVOS_NOVOS, ETAPAS_NOVAS, TAGS_NOVAS, TIPOS_DOC_NOVOS, UF,  # noqa: E402
                     ano, bbcode_para_markdown, canal_origem, data, data_hora, digitos, email, fase_geral, moeda,
                     natureza, nome_pessoa, normalizar, numero_br, sim_nao, telefone, texto, tribunal)
from twenty_api import ErroTwenty, Twenty  # noqa: E402

cfg, URL, AMBIENTE, _ = carregar()
modo_migracao._cfg = (URL, cfg["TWENTY_API_KEY"], AMBIENTE)
TW = Twenty(URL, cfg["TWENTY_API_KEY"])
MODO = sys.argv[1] if len(sys.argv) > 1 else "plano"
SALVADOR = AMBIENTE.endswith("-salvador")
FUNIL = FUNIL_SALVADOR if SALVADOR else FUNIL_PRINCIPAL
ALVO_NOTA = "targetOportunidadeSalvadorId" if SALVADOR else "targetNegociacaoId"
ESTADO_ARQ = os.path.join(AQUI, "saida", f"estado_{AMBIENTE}.json")
LINK_BITRIX = "https://precatur.bitrix24.com.br/crm/deal/details/{}/"


def ligar_modo():
    # O workspace da Salvador não tem as automações Precatur (nem a configuração do modo)
    if not SALVADOR:
        modo_migracao.ligar(30)


def log(*a):
    print(datetime.now().strftime("%H:%M:%S"), *a, flush=True)


def novo_id():
    return str(uuid.uuid4())


# ---------------------------------------------------------------- estado
def carregar_estado():
    if os.path.exists(ESTADO_ARQ):
        return json.load(open(ESTADO_ARQ, encoding="utf-8"))
    return {"deals": {}, "pessoas": {}, "empresas": {}, "notas": {}, "tarefas": {}, "lotes": {}, "criados": defaultdict(list)}


def salvar_estado(e):
    tmp = ESTADO_ARQ + ".tmp"
    json.dump(e, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, ESTADO_ARQ)


def registrar(e, plural, ids):
    e.setdefault("criados", {}).setdefault(plural, []).extend(ids)


# ---------------------------------------------------------------- leitura do Bitrix
def ler_bitrix():
    log("lendo o Bitrix...")
    campos = bx.chamar("crm.deal.fields")["result"]
    deals = [d for d in bx.listar_por_id("crm.deal.list", ["*", "UF_*"]) if str(d["CATEGORY_ID"]) == FUNIL]
    deals.sort(key=lambda d: int(d["ID"]))
    usuarios, start = [], 0
    while True:
        r = bx.chamar("user.get", {"start": start, "FILTER": {}})
        usuarios += r.get("result", [])
        if "next" not in r:
            break
        start = r["next"]
    contatos = {c["ID"]: c for c in bx.listar_por_id("crm.contact.list", ["ID", "NAME", "SECOND_NAME", "LAST_NAME", "PHONE", "EMAIL"])}
    log(f"  {len(deals)} negócios do funil {'Salvador' if SALVADOR else 'principal'}, {len(contatos)} contatos, {len(usuarios)} usuários")
    return campos, deals, {str(u["ID"]): u for u in usuarios}, contatos


def ler_comentarios(ids):
    """{deal_id: [comentário]} em chamadas batch de 50 negócios."""
    saida = {}
    for i in range(0, len(ids), 50):
        cmds = {f"d{x}": "crm.timeline.comment.list?" + urllib.parse.urlencode(
            {"filter[ENTITY_ID]": x, "filter[ENTITY_TYPE]": "deal",
             "select[]": ["ID", "CREATED", "AUTHOR_ID", "COMMENT", "FILES"]}, doseq=True) for x in ids[i:i + 50]}
        res, _ = bx.lote_de_comandos(cmds)
        for chave, itens in (res or {}).items():
            saida[chave[1:]] = itens or []
    return saida


def ler_ligacoes():
    """Ligações (atividade tipo 2) ligadas a negócios: {deal_id: [ligação]}."""
    itens = bx.listar_por_id("crm.activity.list", ["ID", "OWNER_ID", "SUBJECT", "START_TIME", "END_TIME", "DIRECTION",
                                                   "RESPONSIBLE_ID", "DESCRIPTION", "COMPLETED", "SETTINGS"],
                             {"OWNER_TYPE_ID": 2, "TYPE_ID": 2})
    por_deal = defaultdict(list)
    for a in itens:
        por_deal[str(a["OWNER_ID"])].append(a)
    return por_deal


def ler_tarefas():
    tarefas, start = [], 0
    while True:
        r = bx.chamar("tasks.task.list", {"select": ["ID", "TITLE", "DESCRIPTION", "STATUS", "DEADLINE", "RESPONSIBLE_ID",
                                                     "CREATED_DATE", "CLOSED_DATE", "UF_CRM_TASK", "CREATED_BY"],
                                          "order": {"ID": "ASC"}, "start": start})
        tarefas += (r.get("result") or {}).get("tasks", [])
        if "next" not in r:
            return tarefas
        start = r["next"]


# ---------------------------------------------------------------- usuários -> membros
def mapear_membros(usuarios):
    membros = TW.gql("{ workspaceMembers(first:200){ edges{ node{ id userEmail name{ firstName lastName } } } } }")
    membros = [e["node"] for e in membros["workspaceMembers"]["edges"]]
    por_email = {(m.get("userEmail") or "").lower(): m["id"] for m in membros}
    por_nome = {normalizar(f"{m['name']['firstName']} {m['name']['lastName']}"): m["id"] for m in membros}
    ti = por_email.get("ti@precatur.com.br")
    mapa = {}
    for uid, u in usuarios.items():
        nome = f"{u.get('NAME') or ''} {u.get('LAST_NAME') or ''}".strip()
        mid = por_email.get((u.get("EMAIL") or "").lower()) or por_nome.get(normalizar(nome))
        mapa[uid] = {"nome": nome or f"usuário {uid}", "membro": mid, "ativo": bool(u.get("ACTIVE"))}
    return mapa, ti


# ---------------------------------------------------------------- montagem dos registros
def valor_campo(meta, v, usuarios):
    """Valor legível de um campo do Bitrix para a nota "Dados do Bitrix"."""
    if v in (None, "", [], False) or (isinstance(v, str) and v.strip() in ("", "-")):
        return None
    tipo = meta.get("type")
    if tipo == "enumeration":
        itens = {str(i["ID"]): i["VALUE"] for i in meta.get("items", [])}
        vs = v if isinstance(v, list) else [v]
        return ", ".join(itens.get(str(x), str(x)) for x in vs)
    if tipo in ("user", "employee"):
        vs = v if isinstance(v, list) else [v]
        return ", ".join(f"{usuarios.get(str(x), {}).get('NAME', '')} {usuarios.get(str(x), {}).get('LAST_NAME', '')}".strip() or str(x) for x in vs)
    if tipo == "money":
        n = numero_br(v)
        return f"R$ {n:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") if n is not None else str(v)
    if tipo == "boolean":
        return "Sim" if str(v) in ("1", "Y", "true") else None
    if tipo == "file":
        return None
    if isinstance(v, (list, dict)):
        return json.dumps(v, ensure_ascii=False)[:500]
    return str(v).strip()


SISTEMA = {"ID", "TITLE", "TYPE_ID", "TAX_VALUE", "STAGE_SEMANTIC_ID", "OPENED", "IS_RETURN_CUSTOMER", "IS_REPEATED_APPROACH",
           "IS_RECURRING", "IS_NEW", "IS_MANUAL_OPPORTUNITY", "CURRENCY_ID", "CATEGORY_ID", "MYCOMPANY_ID", "OPPORTUNITY",
           "LAST_ACTIVITY_BY", "MODIFY_BY_ID", "MOVED_BY_ID", "LAST_COMMUNICATION_TIME", "ORIGINATOR_ID", "ORIGIN_ID",
           "PROBABILITY", "LOCATION_ID", "QUOTE_ID", "LEAD_ID", "CONTACT_IDS"}


def nota_dados_bitrix(d, campos, usuarios, etapas_nome):
    linhas = [f"Negócio **{d['ID']}** no Bitrix: {LINK_BITRIX.format(d['ID'])}", "",
              f"- **Etapa no Bitrix:** {etapas_nome.get(d['STAGE_ID'], d['STAGE_ID'])}"]
    for k, meta in campos.items():
        if k in SISTEMA or k == "STAGE_ID":
            continue
        v = valor_campo(meta, d.get(k), usuarios)
        if v is None:
            continue
        rotulo = (meta.get("listLabel") or meta.get("formLabel") or meta.get("title") or k).strip()
        v = v.replace("\n", " ").strip()
        linhas.append(f"- **{rotulo}:** {v[:2000]}")
    return "\n".join(linhas)


def montar_salvador(d, ctx):
    """Negócio do funil Salvador -> oportunidadeSalvador (workspace da filial, sem pessoas/precatório)."""
    uf = lambda chave: d.get(UF_SALVADOR[chave])  # noqa: E731
    etapa = ETAPAS_SALVADOR.get(d["STAGE_ID"])
    if etapa is None:
        raise ValueError(f"etapa sem de-para: {d['STAGE_ID']}")
    contato = ctx["contatos"].get(str(d.get("CONTACT_ID") or ""))
    nome = texto(uf("nome")) or (f"{contato.get('NAME') or ''} {contato.get('LAST_NAME') or ''}".strip() if contato else None) or texto(d.get("TITLE"))
    fone = texto(uf("telefone")) or (texto((contato.get("PHONE") or [{}])[0].get("VALUE")) if contato and contato.get("PHONE") else None)
    mail = email((contato.get("EMAIL") or [{}])[0].get("VALUE")) if contato and contato.get("EMAIL") else None
    resp = ctx["membros"].get(str(d.get("ASSIGNED_BY_ID")), {})
    obs = [x for x in (texto(uf("consideracoes")), texto(d.get("COMMENTS"))) if x]
    if not resp.get("membro") and resp.get("nome"):
        obs.insert(0, f"Responsável no Bitrix: {resp['nome']}")
    ids = {"negociacao": novo_id(), "precatorio": None}
    recs = defaultdict(list)
    recs["oportunidadesSalvador"].append(_sem_nulos({
        "id": ids["negociacao"], "name": (nome or f"Negócio {d['ID']}")[:200], "createdAt": data_hora(d.get("DATE_CREATE")),
        "etapa": etapa, "cpfCnpjCedente": texto(uf("cpf")), "telefone": fone, "email": mail,
        "canalOrigem": canal_salvador(uf("origem")), "numeroPrecatorio": texto(uf("precatorio")),
        "numeroProcesso": texto(uf("processo")), "enteDevedor": texto(uf("ente")),
        "tribunal": tribunal(uf("processo")) or tribunal(uf("precatorio")),
        "valorOficio": moeda(uf("valor_oficio")), "propostaInicial": moeda(uf("proposta_inicial")),
        "contraProposta": moeda(uf("contra_proposta")), "valorCedente": moeda(uf("valor_cedente")),
        "percentualDesembolso": numero_br(uf("percentual_desembolso")), "dataEntrada": data_hora(d.get("DATE_CREATE")),
        "dataFechamento": data_hora(d.get("CLOSEDATE")) if d.get("CLOSED") == "Y" else None,
        "motivoRecusa": "Análise recusada no Bitrix" if etapa == "ANALISE_RECUSADA" else None,
        "responsavelId": resp.get("membro") or ctx["ti"],
        "observacoes": {"markdown": "\n\n".join(obs)} if obs else None,
    }))
    nid = novo_id()
    recs["notes"].append({"id": nid, "title": f"Dados do Bitrix (negócio {d['ID']})", "createdAt": data_hora(d.get("DATE_CREATE")),
                          "bodyV2": {"markdown": nota_dados_bitrix(d, ctx["campos"], ctx["usuarios"], ctx["etapas_nome"])}})
    recs["noteTargets"].append({"id": novo_id(), "noteId": nid, ALVO_NOTA: ids["negociacao"]})
    return recs, ids


def montar_deal(d, ctx):
    """Registros do Twenty para um negócio. Devolve dict {plural: [registros]} e o resumo do estado."""
    e, usuarios, membros, ti, contatos = ctx["estado"], ctx["usuarios"], ctx["membros"], ctx["ti"], ctx["contatos"]
    destino = ETAPAS.get(d["STAGE_ID"])
    if destino is None:
        raise ValueError(f"etapa sem de-para: {d['STAGE_ID']}")
    uf = lambda chave: d.get(UF[chave])  # noqa: E731
    recs = defaultdict(list)
    ids = {}

    resp = membros.get(str(d.get("ASSIGNED_BY_ID")), {})
    resp_membro = resp.get("membro") or ti
    resp_nome = resp.get("nome")
    # Quem criou o card no Bitrix (atribuição da SDR que trouxe o lead) — Victor, 07/12
    criador_nome = membros.get(str(d.get("CREATED_BY_ID")), {}).get("nome")

    # Cedente: CPF > contato do Bitrix > o próprio negócio
    contato = contatos.get(str(d.get("CONTACT_ID") or ""))
    cpf = digitos(uf("cpf"))
    chave_pessoa = f"cpf:{cpf}" if len(cpf) in (11, 14) else (f"contato:{contato['ID']}" if contato else f"deal:{d['ID']}")
    nome_cedente = texto(uf("nome")) or (f"{contato.get('NAME') or ''} {contato.get('LAST_NAME') or ''}".strip() if contato else None) or texto(d.get("TITLE"))
    if chave_pessoa not in e["pessoas"] and chave_pessoa not in ctx["pessoas_novas"]:
        pid = novo_id()
        fone = telefone(uf("telefone")) or (telefone((contato.get("PHONE") or [{}])[0].get("VALUE")) if contato and contato.get("PHONE") else None)
        mail = email((contato.get("EMAIL") or [{}])[0].get("VALUE")) if contato and contato.get("EMAIL") else None
        p = {"id": pid, "name": nome_pessoa(nome_cedente), "jobTitle": "Cedente", "createdAt": data_hora(d.get("DATE_CREATE"))}
        if fone:
            p["phones"] = fone
        if mail:
            p["emails"] = {"primaryEmail": mail}
        recs["people"].append(p)
        ctx["pessoas_novas"][chave_pessoa] = pid
    cedente_id = e["pessoas"].get(chave_pessoa) or ctx["pessoas_novas"][chave_pessoa]

    # Advogado do cedente (texto no Bitrix)
    advogado_id = None
    adv = texto(uf("advogado_cedente"))
    if adv and normalizar(adv) not in ("nao", "nao tem", "sem advogado", "nao possui", "n/a", "na"):
        chave = f"advogado:{normalizar(adv)}"
        if chave not in e["pessoas"] and chave not in ctx["pessoas_novas"]:
            aid = novo_id()
            recs["people"].append({"id": aid, "name": nome_pessoa(adv), "jobTitle": "Advogado do cedente"})
            ctx["pessoas_novas"][chave] = aid
        advogado_id = e["pessoas"].get(chave) or ctx["pessoas_novas"][chave]

    # Ente devedor
    ente_id = None
    ente = texto(uf("ente"))
    if ente:
        chave = normalizar(ente)
        if chave not in e["empresas"] and chave not in ctx["empresas_novas"]:
            cid = novo_id()
            recs["companies"].append({"id": cid, "name": ente[:200]})
            ctx["empresas_novas"][chave] = cid
        ente_id = e["empresas"].get(chave) or ctx["empresas_novas"][chave]

    titulo = texto(d.get("TITLE")) or nome_cedente or f"Negócio {d['ID']}"
    criado = data_hora(d.get("DATE_CREATE"))
    movido = data_hora(d.get("MOVED_TIME")) or criado

    # Precatório (a pasta de documentos do caso)
    ids["precatorio"] = novo_id()
    recs["precatorios"].append(_sem_nulos({
        "id": ids["precatorio"], "name": titulo[:200], "createdAt": criado,
        "numeroPrecatorio": texto(uf("precatorio")), "numeroProcessoOriginario": texto(uf("processo")),
        "tribunal": tribunal(uf("processo")) or tribunal(uf("precatorio")), "natureza": natureza(uf("natureza")),
        "anoOrcamentario": ano(uf("ano_orcamentario")), "valorDeFace": moeda(uf("valor_oficio")),
        "valorAtualizado": moeda(uf("calculo_atualizado")), "faseGeral": fase_geral(destino),
        "cedenteId": cedente_id, "advogadoId": advogado_id, "enteDevedorId": ente_id, "responsavelId": resp_membro,
    }))

    # Negociação
    aceite = sim_nao(uf("aceite"))
    if destino.get("aceite"):
        aceite = True
    motivo = None
    if destino["status"] == "PERDIDO":
        motivo = MOTIVO_DO_CAMPO.get(str(uf("motivo_perda") or "")) or destino.get("motivo")
    tags = [t for t in (destino.get("tag"), destino.get("esfera")) if t]
    if not destino.get("esfera") and str(uf("uf_precatorio") or "") == "175":
        tags.append("FEDERAL")
    consideracoes = [x for x in (texto(uf("consideracoes_comercial")),) if x]
    contexto = [f"Origem do lead no Bitrix: {texto(uf('origem'))}"] if texto(uf("origem")) else []
    ids["negociacao"] = novo_id()
    neg = _sem_nulos({
        "id": ids["negociacao"], "name": titulo[:200], "createdAt": criado, "status": destino["status"],
        "entrouNaEtapaEm": movido, "precatorioId": ids["precatorio"], "cedenteId": cedente_id,
        "responsavelComercialId": resp_membro, "responsavelBitrix": resp_nome, "idBitrix": str(d["ID"]),
        "criadoPorBitrix": criador_nome, "idExterno": texto(d.get("UF_CRM_ID_EXTERNO")),
        "nomeCedente": nome_cedente, "cpfCnpjCedente": texto(uf("cpf")), "telefone": texto(uf("telefone")),
        "numeroPrecatorio": texto(uf("precatorio")), "numeroProcesso": texto(uf("processo")), "enteDevedor": ente,
        "valorOficio": moeda(uf("valor_oficio")), "propostaInicial": moeda(uf("proposta_inicial")),
        "contraProposta": moeda(uf("contra_proposta")), "valorCedente": moeda(uf("valor_cedente")),
        "valorDesembolso": moeda(uf("valor_desembolso")), "valorComissao": moeda(uf("valor_comissao")),
        "percentualDesembolso": numero_br(uf("percentual_desembolso")), "aceite": aceite,
        "confirmacaoDiretorComercial": True if str(uf("confirmacao_diretor") or "") in ("1", "Y") else None,
        "cessionario": texto(uf("cessionario")), "canalOrigem": canal_origem(uf("origem")),
        "decisaoJuridica": destino.get("decisao"), "motivoPerda": motivo,
        "detalhePerda": texto(d.get("COMMENTS"))[:2000] if motivo and texto(d.get("COMMENTS")) else None,
        "dataFechamento": data(d.get("CLOSEDATE")) if d.get("CLOSED") == "Y" else None,
        "tags": tags or None,
        "consideracoes": {"markdown": "\n\n".join(consideracoes)} if consideracoes else None,
        "contextoCaptacao": {"markdown": "\n\n".join(contexto)} if contexto else None,
        "observacoes": {"markdown": texto(d.get("COMMENTS"))} if texto(d.get("COMMENTS")) else None,
    })
    recs["negociacoes"].append(neg)

    # Análise jurídica (só quando o negócio chegou ao jurídico ou foi recusado nele)
    if destino.get("analise"):
        advogado_analise = membros.get(str(uf("advogado_analise") or ""), {}).get("membro")
        ids["analise"] = novo_id()
        recs["analisesJuridicas"].append(_sem_nulos({
            "id": ids["analise"], "name": titulo[:200], "createdAt": criado, "status": destino["analise"],
            "entrouNaEtapaEm": movido, "negociacaoId": ids["negociacao"], "precatorioId": ids["precatorio"],
            "advogadoResponsavelId": advogado_analise, "natureza": natureza(uf("natureza")),
            "regime": texto(uf("regime")), "anoOrcamentario": ano(uf("ano_orcamentario")),
            # "Previsão Alfred": SÓ o campo do Alfred. Vazio fica vazio — o "Ano pagador pelo ente" é o
            # ano da fila que o ente está pagando, não uma previsão (Victor, 07/12).
            "previsaoPagamentoAno": ano(uf("previsao_pgto")),
            "numeroOficio": texto(uf("numero_oficio")),
            "honorariosContratuaisPercentual": numero_br(uf("honorarios_pct")),
            "calculoAtualizadoValor": moeda(uf("calculo_atualizado")),
            "observacoesPreAnalise": {"markdown": texto(uf("obs_pre_analise"))} if texto(uf("obs_pre_analise")) else None,
            "pendenciasProvidenciar": {"markdown": texto(uf("consideracoes_juridico"))} if texto(uf("consideracoes_juridico")) else None,
        }))
        if advogado_analise:
            neg["advogadoJuridicoId"] = advogado_analise

    # Pagamento ao cedente e pós-compra (negócio comprado)
    if destino.get("pagamento"):
        valor = moeda(uf("valor_cedente")) or moeda(uf("contra_proposta")) or moeda(uf("proposta_inicial"))
        ids["pagamento"] = novo_id()
        recs["pagamentos"].append(_sem_nulos({
            # Título = nome do negócio, sem o prefixo "Pagamento ao cedente - " (Financeiro, 16/12/2026)
            "id": ids["pagamento"], "name": titulo[:200], "createdAt": criado,
            "tipo": "PAGAMENTO_AO_CEDENTE", "status": destino["pagamento"], "valor": valor, "valorAquisicao": valor,
            "precatorioId": ids["precatorio"], "negociacaoId": ids["negociacao"],
            "dataEfetiva": data(d.get("CLOSEDATE")) if destino["pagamento"] == "PAGO" else None,
        }))
    if destino.get("pos"):
        ids["posCompra"] = novo_id()
        recs["acompanhamentosPosCompra"].append(_sem_nulos({
            "id": ids["posCompra"], "name": titulo[:200], "createdAt": criado, "etapa": destino["pos"],
            "entrouNaEtapaEm": movido, "negociacaoId": ids["negociacao"], "precatorioId": ids["precatorio"],
            "pagamentoId": ids.get("pagamento"), "novoCessionario": destino.get("cessionario") or (texto(uf("cessionario")) if destino["pos"] == "CEDIDO_A_TERCEIRO" else None),
        }))

    # Nota com todos os dados do Bitrix (nada se perde, mesmo o que não tem campo no Twenty)
    nid = novo_id()
    recs["notes"].append({"id": nid, "title": f"Dados do Bitrix (negócio {d['ID']})", "createdAt": criado,
                          "bodyV2": {"markdown": nota_dados_bitrix(d, ctx["campos"], usuarios, ctx["etapas_nome"])}})
    recs["noteTargets"].append({"id": novo_id(), "noteId": nid, ALVO_NOTA: ids["negociacao"]})
    ids["nota_dados"] = nid
    return recs, ids


def _sem_nulos(d):
    return {k: v for k, v in d.items() if v is not None}


def notas_de_comentarios(d, comentarios, ids, ctx):
    recs = defaultdict(list)
    for c in comentarios:
        chave = f"comentario:{c['ID']}"
        if chave in ctx["estado"]["notas"]:
            continue
        autor = ctx["membros"].get(str(c.get("AUTHOR_ID")), {}).get("nome") or "?"
        quando = data_hora(c.get("CREATED"))
        corpo = bbcode_para_markdown(c.get("COMMENT")) or "(sem texto)"
        arqs = c.get("FILES") or {}
        arquivos = [f.get("name") for f in (arqs.values() if isinstance(arqs, dict) else arqs) if isinstance(f, dict) and f.get("name")]
        if arquivos:
            corpo += "\n\n**Arquivos:** " + ", ".join(arquivos) + " (na aba Arquivos)"
        nid = novo_id()
        quando_txt = datetime.fromisoformat(quando.replace("Z", "+00:00")).astimezone().strftime("%d/%m/%Y %H:%M") if quando else ""
        recs["notes"].append(_sem_nulos({"id": nid, "title": f"Comentário de {autor} no Bitrix ({quando_txt})"[:200],
                                         "createdAt": quando, "bodyV2": {"markdown": corpo[:20000]}}))
        recs["noteTargets"].append({"id": novo_id(), "noteId": nid, ALVO_NOTA: ids["negociacao"]})
        ctx["notas_novas"][chave] = nid
    return recs


def notas_de_ligacoes(d, ligacoes, ids, ctx):
    recs = defaultdict(list)
    for a in ligacoes:
        chave = f"ligacao:{a['ID']}"
        if chave in ctx["estado"]["notas"]:
            continue
        quem = ctx["membros"].get(str(a.get("RESPONSIBLE_ID")), {}).get("nome") or "?"
        ini, fim = data_hora(a.get("START_TIME")), data_hora(a.get("END_TIME"))
        dur = ""
        if ini and fim:
            s = int((datetime.fromisoformat(fim.replace("Z", "+00:00")) - datetime.fromisoformat(ini.replace("Z", "+00:00"))).total_seconds())
            dur = f"{s // 60} min {s % 60} s" if s > 0 else ""
        sentido = {"1": "recebida", "2": "feita"}.get(str(a.get("DIRECTION")), "")
        corpo = "\n".join(x for x in [
            f"- **Ligação {sentido}** por {quem}" if sentido else f"- **Ligação** por {quem}",
            f"- **Assunto:** {texto(a.get('SUBJECT'))}" if texto(a.get("SUBJECT")) else "",
            f"- **Duração:** {dur}" if dur else "",
            "", bbcode_para_markdown(a.get("DESCRIPTION")) or ""] if x is not None)
        nid = novo_id()
        recs["notes"].append(_sem_nulos({"id": nid, "title": f"Ligação {sentido} - {quem}".strip()[:200],
                                         "createdAt": ini, "bodyV2": {"markdown": corpo.strip()}}))
        recs["noteTargets"].append({"id": novo_id(), "noteId": nid, ALVO_NOTA: ids["negociacao"]})
        ctx["notas_novas"][chave] = nid
    return recs


STATUS_TAREFA = {"5": "DONE", "4": "DONE", "3": "IN_PROGRESS"}


def registros_tarefa(t, alvos, ctx):
    """Tarefa do Bitrix -> task + taskTargets (um por negociação migrada ligada a ela)."""
    resp = ctx["membros"].get(str(t.get("responsibleId")), {})
    corpo = bbcode_para_markdown(t.get("description"))
    if not resp.get("membro") and resp.get("nome"):
        corpo = f"Responsável no Bitrix: {resp['nome']}\n\n{corpo}".strip()
    tid = novo_id()
    task = _sem_nulos({"id": tid, "title": (texto(t.get("title")) or "Tarefa do Bitrix")[:200],
                       "status": STATUS_TAREFA.get(str(t.get("status")), "TODO"),
                       "dueAt": data_hora(t.get("deadline")), "terminoEm": data_hora(t.get("closedDate")),
                       "createdAt": data_hora(t.get("createdDate")),
                       "assigneeId": resp.get("membro") or ctx["ti"],
                       "bodyV2": {"markdown": corpo} if corpo else None})
    alvos_recs = [{"id": novo_id(), "taskId": tid, ALVO_NOTA: n} for n in alvos]
    return tid, task, alvos_recs


# ---------------------------------------------------------------- gravação de um lote
ORDEM = [("oportunidadeSalvador", "oportunidadesSalvador"), ("person", "people"), ("company", "companies"), ("precatorio", "precatorios"), ("negociacao", "negociacoes"),
         ("analiseJuridica", "analisesJuridicas"), ("pagamento", "pagamentos"),
         ("acompanhamentoPosCompra", "acompanhamentosPosCompra"), ("note", "notes"), ("noteTarget", "noteTargets"),
         ("task", "tasks"), ("taskTarget", "taskTargets")]


def gravar(recs, estado):
    """Cria na ordem das dependências. Devolve {plural: set(ids com erro)} e mensagens de erro."""
    falhos, msgs = defaultdict(set), []
    for singular, plural in ORDEM:
        lista = recs.get(plural) or []
        # dependência caiu (ex.: negociação não criada): não tenta os filhos
        lista = [r for r in lista if not _depende_de_falho(r, falhos)]
        if not lista:
            continue
        ok, erros = TW.criar(singular, plural, lista)
        if plural == "people" and erros:
            # telefone/e-mail inválido ou e-mail repetido: cria a pessoa só com o nome
            ok2, erros = TW.criar(singular, plural, [{k: r[k] for k in ("id", "name", "jobTitle", "createdAt") if k in r} for r, _ in erros])
            ok += ok2
        registrar(estado, plural, ok)
        for r, msg in erros:
            falhos[plural].add(r["id"])
            msgs.append(f"{plural}: {msg[:200]}")
    return falhos, msgs


def _depende_de_falho(r, falhos):
    todos = set().union(*falhos.values()) if falhos else set()
    return any(k.endswith("Id") and v in todos for k, v in r.items() if isinstance(v, str))


def juntar(*partes):
    total = defaultdict(list)
    for p in partes:
        for k, v in p.items():
            total[k] += v
    return total


def lote_tela(numero, total, inicio):
    """Cria o registro do lote na tela /migracao."""
    lid = novo_id()
    try:
        TW.criar("loteMigracao", "lotesMigracao", [{"id": lid, "name": f"Lote {numero}", "numero": numero,
                                                    "status": "EM_ANDAMENTO", "funil": "Filial Salvador" if SALVADOR else "Pipeline padrão",
                                                    "negociosTotal": total, "negociosOk": 0, "negociosErro": 0,
                                                    "comentarios": 0, "arquivos": 0, "arquivosErro": 0, "bytes": 0,
                                                    "iniciadoEm": inicio}])
    except ErroTwenty as ex:
        log("  aviso: não consegui criar o lote na tela:", ex)
    return lid


def migrar_negocios():
    estado = carregar_estado()
    for k in ("deals", "pessoas", "empresas", "notas", "tarefas", "lotes"):
        estado.setdefault(k, {})
    campos, deals, usuarios, contatos = ler_bitrix()
    membros, ti = mapear_membros(usuarios)
    if not ti and not SALVADOR:
        sys.exit("Falta o usuário TI (ti@precatur.com.br) no Twenty: é o responsável dos negócios de quem saiu.")
    etapas_nome = {}
    for s in bx.chamar("crm.status.list", {"filter": {"ENTITY_ID": f"DEAL_STAGE_{FUNIL}" if SALVADOR else "DEAL_STAGE"}})["result"]:
        etapas_nome[s["STATUS_ID"]] = s["NAME"]
    pendentes = [d for d in deals if str(d["ID"]) not in estado["deals"]]
    if AMOSTRA:
        por_etapa = defaultdict(list)
        for d in reversed(pendentes):  # os mais recentes, que têm mais dados
            if len(por_etapa[d["STAGE_ID"]]) < 3:
                por_etapa[d["STAGE_ID"]].append(d)
        pendentes = sorted((d for v in por_etapa.values() for d in v), key=lambda d: int(d["ID"]))
    if LIMITE:
        pendentes = pendentes[:LIMITE]
    log(f"{len(estado['deals'])} já migrados; {len(pendentes)} a migrar agora em lotes de {TAMANHO_LOTE}")
    if not pendentes:
        return estado

    ids_pend = [str(d["ID"]) for d in pendentes]
    log("lendo comentários...")
    comentarios = ler_comentarios(ids_pend)
    log(f"  {sum(len(v) for v in comentarios.values())} comentários; lendo ligações...")
    ligacoes = ler_ligacoes()
    log("lendo tarefas...")
    tarefas = ler_tarefas()
    tarefas_por_deal = defaultdict(list)
    for t in tarefas:
        for v in t.get("ufCrmTask") or []:
            if str(v).startswith("D_"):
                tarefas_por_deal[str(v)[2:]].append(t)
    log(f"  {len(tarefas)} tarefas no Bitrix, {sum(1 for t in tarefas if t.get('ufCrmTask'))} ligadas ao CRM")

    # O servidor relê o modo a cada 10 s: liga antes e espera, senão o 1º lote dispara as automações
    if not SALVADOR:
        ligar_modo()
        log("modo migração ligado; esperando o servidor perceber...")
        time.sleep(13)

    ctx = {"estado": estado, "usuarios": usuarios, "membros": membros, "ti": ti, "contatos": contatos,
           "campos": campos, "etapas_nome": etapas_nome}
    numero_base = max([int(n) for n in estado["lotes"]] or [0])
    for i in range(0, len(pendentes), TAMANHO_LOTE):
        parte = pendentes[i:i + TAMANHO_LOTE]
        numero = numero_base + i // TAMANHO_LOTE + 1
        inicio = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        ligar_modo()
        lote_id = lote_tela(numero, len(parte), inicio)
        ctx.update({"pessoas_novas": {}, "empresas_novas": {}, "notas_novas": {}})
        recs, por_deal, erros = defaultdict(list), {}, []
        for d in parte:
            try:
                r, ids = (montar_salvador if SALVADOR else montar_deal)(d, ctx)
                r2 = notas_de_comentarios(d, comentarios.get(str(d["ID"]), []), ids, ctx)
                r3 = notas_de_ligacoes(d, ligacoes.get(str(d["ID"]), []), ids, ctx)
                recs = juntar(recs, r, r2, r3)
                por_deal[str(d["ID"])] = ids
            except Exception as ex:  # um negócio ruim não para o lote
                erros.append(f"negócio {d['ID']}: {ex}")
        # Tarefas ligadas a estes negócios (uma tarefa ligada a vários negócios é criada uma vez só)
        tarefas_novas = {}
        for did, ids in por_deal.items():
            for t in tarefas_por_deal.get(did, []):
                if str(t["id"]) in estado["tarefas"]:
                    continue
                if str(t["id"]) not in tarefas_novas:
                    tid, task, _ = registros_tarefa(t, [], ctx)
                    tarefas_novas[str(t["id"])] = tid
                    recs["tasks"].append(task)
                recs["taskTargets"].append({"id": novo_id(), "taskId": tarefas_novas[str(t["id"])], ALVO_NOTA: ids["negociacao"]})

        falhos, msgs = gravar(recs, estado)
        erros += msgs
        neg_falhas = falhos.get("negociacoes", set()) | falhos.get("precatorios", set()) | falhos.get("oportunidadesSalvador", set())
        ok = 0
        for did, ids in por_deal.items():
            if ids["negociacao"] in neg_falhas or ids["precatorio"] in neg_falhas:
                # sem negociação, o precatório sozinho não serve: desfaz para tentar de novo depois
                if ids["precatorio"] and ids["precatorio"] not in neg_falhas:
                    try:
                        TW.destruir("precatorios", [ids["precatorio"]])
                    except ErroTwenty:
                        pass
                continue
            estado["deals"][did] = {**ids, "lote": numero}
            ok += 1
        estado["pessoas"].update({k: v for k, v in ctx["pessoas_novas"].items() if v not in falhos.get("people", set())})
        estado["empresas"].update({k: v for k, v in ctx["empresas_novas"].items() if v not in falhos.get("companies", set())})
        estado["notas"].update({k: v for k, v in ctx["notas_novas"].items() if v not in falhos.get("notes", set())})
        estado["tarefas"].update({k: v for k, v in tarefas_novas.items() if v not in falhos.get("tasks", set())})
        n_coment = sum(1 for k, v in ctx["notas_novas"].items() if k.startswith("comentario:") and v not in falhos.get("notes", set()))
        estado["lotes"][str(numero)] = {"ok": ok, "erros": erros, "deals": [str(d["ID"]) for d in parte], "tela": lote_id}
        salvar_estado(estado)
        status = "CONCLUIDO" if not erros else ("COM_ERROS" if ok else "FALHOU")
        try:
            TW.atualizar("loteMigracao", lote_id, {"status": status, "negociosOk": ok, "negociosErro": len(parte) - ok,
                                                   "comentarios": n_coment, "erros": "\n".join(erros)[:5000] or None,
                                                   "concluidoEm": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")})
        except ErroTwenty as ex:
            log("  aviso: não consegui atualizar o lote na tela:", ex)
        log(f"lote {numero}: {ok}/{len(parte)} negócios, {n_coment} comentários, {len(tarefas_novas)} tarefas" +
            (f", {len(erros)} erros (1º: {erros[0][:160]})" if erros else ""))

    # Tarefas que não são de nenhum negócio do funil principal (pedido: "tarefas todas")
    if not LIMITE and not AMOSTRA and not SALVADOR:
        migrar_tarefas_soltas(tarefas, deals, estado, ctx)
    return estado


def migrar_tarefas_soltas(tarefas, deals, estado, ctx):
    ids_principal = {str(d["ID"]) for d in deals}
    novas = []
    for t in tarefas:
        if str(t["id"]) in estado["tarefas"]:
            continue
        alvos_crm = [str(v)[2:] for v in (t.get("ufCrmTask") or []) if str(v).startswith("D_")]
        if alvos_crm and not any(a in ids_principal for a in alvos_crm):
            continue  # só de negócios fora da migração (Salvador, BNN...)
        if any(a in ids_principal for a in alvos_crm):
            continue  # já tratada junto do negócio (ou o negócio falhou e será refeito)
        tid, task, _ = registros_tarefa(t, [], ctx)
        novas.append((str(t["id"]), task))
    if not novas:
        return
    ligar_modo()
    ok, erros = TW.criar("task", "tasks", [t for _, t in novas])
    registrar(estado, "tasks", ok)
    oks = set(ok)
    estado["tarefas"].update({bid: t["id"] for bid, t in novas if t["id"] in oks})
    salvar_estado(estado)
    log(f"tarefas sem negócio: {len(ok)} criadas, {len(erros)} erros")


# ---------------------------------------------------------------- preparar (metadados)
def objetos():
    q = "{ objects(paging:{first:200}){ edges{ node{ id nameSingular fields(paging:{first:400}){ edges{ node{ id name type options } } } } } } }"
    return {e["node"]["nameSingular"]: e["node"] for e in TW.meta(q)["objects"]["edges"]}


def campo_de(objs, objeto, nome):
    for f in objs[objeto]["fields"]["edges"]:
        if f["node"]["name"] == nome:
            return f["node"]
    return None


def preparar(gravar_de_verdade):
    objs = objetos()
    neg = objs["negociacao"]["id"]
    novos = [
        {"objectMetadataId": neg, "type": "SELECT", "name": "motivoPerda", "label": "Motivo da perda", "icon": "IconThumbDown",
         "isNullable": True, "options": [{"value": v, "label": l, "color": c, "position": i} for i, (v, l, c) in enumerate(MOTIVOS)]},
        {"objectMetadataId": neg, "type": "TEXT", "name": "detalhePerda", "label": "Detalhe da perda", "icon": "IconNotes", "isNullable": True},
        {"objectMetadataId": neg, "type": "TEXT", "name": "responsavelBitrix", "label": "Responsável no Bitrix", "icon": "IconUser", "isNullable": True},
        {"objectMetadataId": neg, "type": "TEXT", "name": "idBitrix", "label": "ID no Bitrix", "icon": "IconHash", "isNullable": True},
        # 07/12: também criados pelo jornada-lead-local/twenty_local_campos_bitrix_extra.py
        {"objectMetadataId": neg, "type": "TEXT", "name": "criadoPorBitrix", "label": "Criado por (Bitrix)", "icon": "IconUserPlus", "isNullable": True},
        {"objectMetadataId": neg, "type": "TEXT", "name": "idExterno", "label": "ID externo (Callix/WhatsApp)", "icon": "IconLink", "isNullable": True},
    ]
    for f in novos:
        if campo_de(objs, "negociacao", f["name"]):
            print(f"negociacao.{f['name']}: já existe")
            continue
        print(f"negociacao.{f['name']}: criar ({f['type']})")
        if gravar_de_verdade:
            TW.meta("mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }", {"i": {"field": f}})
    for objeto, nome, extras in (("negociacao", "tags", TAGS_NOVAS), ("negociacao", "status", ETAPAS_NOVAS),
                                  ("negociacao", "motivoPerda", MOTIVOS_NOVOS), ("attachment", "tipoDocumento", TIPOS_DOC_NOVOS)):
        f = campo_de(objs, objeto, nome)
        if not f:
            print(f"{objeto}.{nome}: NÃO EXISTE (rode antes os scripts da jornada)")
            continue
        valores = {o["value"] for o in f["options"]}
        faltam = [x for x in extras if x[0] not in valores]
        if not extras or not faltam:
            print(f"{objeto}.{nome}: opções já existem")
            continue
        print(f"{objeto}.{nome}: adicionar {', '.join(x[1] for x in faltam)}")
        if gravar_de_verdade:
            opcoes = sorted(f["options"], key=lambda o: o["position"])
            opcoes = [{k: o[k] for k in ("id", "value", "label", "color", "position") if k in o} for o in opcoes]
            for v, l, c, *pos in faltam:
                nova = {"value": v, "label": l, "color": c}
                if pos and pos[0] is not None:
                    opcoes.insert(pos[0], nova)
                else:
                    opcoes.append(nova)
            for i, o in enumerate(opcoes):
                o["position"] = i
            TW.meta("mutation($i:UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                    {"i": {"id": f["id"], "update": {"options": opcoes}}})


# ---------------------------------------------------------------- plano / status / limpar
def plano():
    campos, deals, usuarios, _ = ler_bitrix()
    membros, ti = mapear_membros(usuarios)
    if SALVADOR:
        print("\netapas:", dict(Counter(ETAPAS_SALVADOR.get(d["STAGE_ID"], "SEM DE-PARA " + d["STAGE_ID"]) for d in deals)))
        print("usuário TI no workspace:", "ok" if ti else "não tem (responsável fica vazio quando a pessoa não tiver conta)")
        return
    sem_de_para = Counter(d["STAGE_ID"] for d in deals if d["STAGE_ID"] not in ETAPAS)
    destinos = Counter(ETAPAS[d["STAGE_ID"]]["status"] for d in deals if d["STAGE_ID"] in ETAPAS)
    analises = Counter(ETAPAS[d["STAGE_ID"]].get("analise") for d in deals if d["STAGE_ID"] in ETAPAS and ETAPAS[d["STAGE_ID"]].get("analise"))
    pos = Counter(ETAPAS[d["STAGE_ID"]].get("pos") for d in deals if d["STAGE_ID"] in ETAPAS and ETAPAS[d["STAGE_ID"]].get("pos"))
    print("\nnegociações por etapa:", dict(destinos))
    print("análises jurídicas:", dict(analises))
    print("pós-compra:", dict(pos))
    if sem_de_para:
        print("ETAPAS SEM DE-PARA (não migram até ajustar de_para.py):", dict(sem_de_para))
    resp = Counter(str(d.get("ASSIGNED_BY_ID")) for d in deals)
    print("\nresponsáveis:")
    for uid, n in resp.most_common():
        m = membros.get(uid, {})
        print(f"  {n:5}  {m.get('nome', uid):35} -> {'usuário do Twenty' if m.get('membro') else 'TI (guarda o nome em Responsável no Bitrix)'}"
              f"{'' if m.get('ativo') else '  [inativo no Bitrix]'}")
    print("\nusuário TI no Twenty:", "ok" if ti else "FALTA")
    e = carregar_estado()
    print(f"já migrados neste ambiente: {len(e.get('deals', {}))}")


def status():
    e = carregar_estado()
    print(f"negócios migrados: {len(e.get('deals', {}))}")
    print(f"pessoas: {len(e.get('pessoas', {}))}  entes: {len(e.get('empresas', {}))}  notas: {len(e.get('notas', {}))}  tarefas: {len(e.get('tarefas', {}))}")
    for n, l in sorted(e.get("lotes", {}).items(), key=lambda x: int(x[0])):
        print(f"  lote {n}: {l['ok']}/{len(l['deals'])}" + (f"  {len(l['erros'])} erros" if l["erros"] else ""))
    print("criados por objeto:", {k: len(v) for k, v in e.get("criados", {}).items()})
    print("modo migração:", modo_migracao.status())


def limpar():
    if AMBIENTE != "hml":
        sys.exit("RECUSADO: limpar só roda no HML.")
    e = carregar_estado()
    if e.get("criados", {}).get("attachments"):
        print("attachments:", TW.destruir("attachments", e["criados"]["attachments"]), "apagados")
    for _, plural in reversed(ORDEM):
        ids = e.get("criados", {}).get(plural, [])
        if ids:
            n = TW.destruir(plural, ids)
            print(f"{plural}: {n} apagados")
    lotes = [l.get("tela") for l in e.get("lotes", {}).values() if l.get("tela")]
    if lotes:
        print("lotesMigracao:", TW.destruir("lotesMigracao", lotes))
    os.replace(ESTADO_ARQ, ESTADO_ARQ + f".limpo-{int(time.time())}")
    print("estado arquivado; o próximo 'negocios' começa do zero")


def main():
    if MODO == "plano":
        plano()
    elif MODO == "status":
        status()
    elif MODO == "preparar":
        preparar(True)
    elif MODO == "negocios":
        t0 = time.time()
        try:
            migrar_negocios()
        finally:
            if not SALVADOR:
                modo_migracao.desligar()
            log(f"modo migração desligado; {int(time.time() - t0)} s, {bx.CHAMADAS} chamadas ao Bitrix, {TW.chamadas} ao Twenty")
    elif MODO == "limpar":
        limpar()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
