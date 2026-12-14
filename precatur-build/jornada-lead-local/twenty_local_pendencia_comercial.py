"""Pendência comercial + "Precatório / RPV" pelo Direito creditório (pedido de 14/12/2026).
Ambiente: --ambiente local|hml|prd (ver _ambiente.py). Usa as funções do script do Resumo.

Uso:  python3 twenty_local_pendencia_comercial.py plano
      python3 twenty_local_pendencia_comercial.py aplicar <etapa> [--sim]
      python3 twenty_local_pendencia_comercial.py desfazer <etapa> [--sim]

Etapas, NESTA ordem (o desfazer vai na ordem inversa):
  campos  Análise Jurídica: tag "Pendência comercial" (o jurídico marca; quem tira é o advogado).
          Negociação: a mesma tag, ESPELHADA da análise (só leitura; o servidor recopia).
  visoes  A tag aparece nos Kanbans do comercial e do jurídico, no Resumo da Negociação
          (seção "Outras informações", depois de Pendências), na página da análise e na lista
          "Com pendências"; duas listas novas "Com pendência comercial" (Negociação e Análise).
  carga   Negócios cuja análise mais recente está em "Direito creditório" passam a ter
          "Precatório / RPV" = Direito creditório (dali em diante o servidor faz sozinho).

O aviso ao closer (bate-papo do negócio + sino) e o espelho da tag são do código do servidor
(módulos precatur-commercial-pending e precatur-deal-summary): sem o deploy, a tag fica só na análise.
Fora do local, gravar exige --sim. Cada etapa guarda o que mudou em
backups_twenty[/<ambiente>]/pendencia_<etapa>.json; o desfazer usa esse registro.
"""
import os
import sys
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import twenty_local_resumo_negociacao as base  # noqa: E402  (lê --ambiente/--sim)
from twenty_local_resumo_negociacao import (  # noqa: E402
    AMBIENTE, ErroApi, ErroRede, atualizar_campo, criar_campo, dados, desc_espelho, em_lotes, meta, objetos,
    opcoes, todos, visoes,
)
import time  # noqa: E402

ETAPAS = ["campos", "visoes", "carga"]
TAG = "PENDENCIA_COMERCIAL"
OPCAO_TAG = opcoes([(TAG, "Pendência comercial")], ["orange"])
CAMPO_ANALISE = {
    "name": "pendenciaComercial", "label": "Pendência comercial", "type": "MULTI_SELECT",
    "icon": "IconAlertTriangle", "options": OPCAO_TAG,
    "description": "O jurídico marca quando falta algo do comercial; o closer é avisado no bate-papo do negócio. "
                   "Escreva o que falta em \"Pendências\". Quem tira a tag é o advogado, depois de conferir.",
}
CAMPO_NEGOCIO = {
    "name": "analisePendenciaComercial", "label": "Pendência comercial", "type": "MULTI_SELECT",
    "icon": "IconAlertTriangle", "options": OPCAO_TAG, "isUIEditable": False,
    "description": desc_espelho("Pendência comercial"),
}
NOME_LISTA = "Com pendência comercial"
# Bloco de campos do card do negócio: a tag já está no Resumo, aqui fica oculta
OCULTAR = {"negociacao": ["Negociação Record Page Fields"]}
# Onde a tag entra em cada visão existente: depois deste campo (o primeiro que existir).
# O Twenty põe o campo novo sozinho no fim de algumas visões: ele é reposicionado.
DEPOIS_DE = {
    "negociacao": {"KANBAN": ["recuperado", "tags", "name"], "Resumo da Negociação": ["analisePendencias"]},
    "analiseJuridica": {"KANBAN": ["negociacao", "name"], "Análise Jurídica Record Page Fields": ["status"],
                        "Com pendências": ["status"]},
}
COLUNAS_LISTA = {
    "negociacao": ["name", "analisePendenciaComercial", "analisePendencias", "numeroProcesso", "analiseValorAtualizado",
                   "status", "responsavelComercial",
                   "advogadoJuridico"],
    "analiseJuridica": ["name", "pendenciaComercial", "pendenciasProvidenciar", "status", "advogadoResponsavel",
                        "negociacao"],
}
CAMPO_TAG = {"negociacao": "analisePendenciaComercial", "analiseJuridica": "pendenciaComercial"}
STATUS_DC = "DIREITO_CREDITORIO"


def registro(etapa):
    return os.path.join(base.PASTA_BACKUP, f"pendencia_{etapa}.json")


def _com_registro(etapa):
    """Troca o registro do script do Resumo pelo deste script (mesmas funções de ler/salvar)."""
    base.registro = registro
    return etapa


def salvar(etapa, reg):
    _com_registro(etapa)
    base.salvar(etapa, reg)


def ler_registro(etapa):
    _com_registro(etapa)
    return base.ler_registro(etapa)


def arquivar(etapa):
    _com_registro(etapa)
    base.arquivar(etapa)


# ----------------------------------------------------------------------------- etapa: campos
def plano_campos(obj):
    print("\n== campos")
    for nome_obj, c in (("analiseJuridica", CAMPO_ANALISE), ("negociacao", CAMPO_NEGOCIO)):
        f = obj[nome_obj]["campos"].get(c["name"])
        estado = "a criar" if not f else ("existe" if f["isActive"] else "existe DESATIVADO (reativa)")
        print(f"   {nome_obj}.{c['name']:28} {c['type']:12} {c['label']!r} {estado}")
        if f and f["type"] != c["type"]:
            sys.exit(f"RECUSADO: {nome_obj}.{c['name']} já existe com tipo {f['type']}.")
        # O servidor copia o valor da análise para o negócio: com opções diferentes a cópia falha
        # (e leva junto os outros campos espelhados daquele negócio)
        valores = sorted(o["value"] for o in (f or {}).get("options") or [])
        if f and valores != [TAG]:
            sys.exit(f"RECUSADO: {nome_obj}.{c['name']} já existe com opções {valores} (esperado [{TAG}]).")
        if f and c.get("isUIEditable") is False and f.get("isUIEditable") is not False:
            sys.exit(f"RECUSADO: {nome_obj}.{c['name']} já existe e está editável na tela (deveria ser só leitura).")


def aplicar_campos(obj):
    plano_campos(obj)
    reg = ler_registro("campos") if os.path.exists(registro("campos")) else \
        {"ambiente": AMBIENTE, "criados": [], "reativados": []}
    for nome_obj, c in (("analiseJuridica", CAMPO_ANALISE), ("negociacao", CAMPO_NEGOCIO)):
        f = obj[nome_obj]["campos"].get(c["name"])
        if not f:
            reg["criados"].append(criar_campo(obj[nome_obj]["id"], c))
        elif not f["isActive"]:
            atualizar_campo(f["id"], {"isActive": True})
            reg["reativados"].append(f["id"])
        salvar("campos", reg)
    print("APLICADO (campos).")


def desfazer_campos(obj):
    reg = ler_registro("campos")
    usados = todos("analisesJuridicas", "id", {"pendenciaComercial": {"containsAny": [TAG]}}) \
        if (obj["analiseJuridica"]["campos"].get("pendenciaComercial") or {}).get("isActive") else []
    if usados:
        print(f"   atenção: {len(usados)} análise(s) com a tag; o valor fica guardado no campo desativado")
    # Desativa (não apaga): o que foi marcado continua guardado
    for fid in reg["criados"] + reg["reativados"]:
        try:
            atualizar_campo(fid, {"isActive": False})
        except ErroApi as e:
            if not e.nao_encontrado:
                raise
    arquivar("campos")
    print("DESFEITO (campos): campos desativados.")


# ----------------------------------------------------------------------------- etapa: visoes
def _exigir_campos(obj):
    for nome_obj, nome in CAMPO_TAG.items():
        f = obj[nome_obj]["campos"].get(nome)
        if not f or not f["isActive"]:
            sys.exit(f"RECUSADO: {nome_obj}.{nome} não existe/ativo (rode a etapa campos antes).")


def _alvos_visoes(obj):
    """(objeto, visão, viewField da tag, posição nova, grupo) de cada visão existente que ganha a tag."""
    alvos = []
    for nome_obj, regras in DEPOIS_DE.items():
        campos = obj[nome_obj]["campos"]
        por_id = {f["id"]: n for n, f in campos.items()}
        tag_id = campos[CAMPO_TAG[nome_obj]]["id"]
        for v in visoes(obj[nome_obj]["id"]):
            if v["name"] == NOME_LISTA:
                continue
            ordem = regras.get(v["name"]) or regras.get(v["type"])
            if not ordem:
                continue
            vfs = sorted(v["viewFields"], key=lambda x: x["position"])
            ancora = next((x for n in ordem for x in vfs if por_id.get(x["fieldMetadataId"]) == n and x["isVisible"]),
                          None)
            if ancora is None:
                continue
            # A própria tag não conta como "seguinte" (senão a posição anda a cada desfazer + aplicar)
            seguinte = next((x for x in vfs if x["position"] > ancora["position"] and x["fieldMetadataId"] != tag_id),
                            None)
            pos = (ancora["position"] + seguinte["position"]) / 2 if seguinte else ancora["position"] + 1
            atual = next((x for x in vfs if x["fieldMetadataId"] == tag_id), None)
            alvos.append({"objeto": nome_obj, "visao": v, "viewField": atual, "position": pos,
                          "grupo": ancora.get("viewFieldGroupId"), "depois_de": por_id[ancora["fieldMetadataId"]]})
    return alvos


def _alvos_ocultar(obj):
    alvos = []
    for nome_obj, nomes in OCULTAR.items():
        tag_id = obj[nome_obj]["campos"][CAMPO_TAG[nome_obj]]["id"]
        for v in visoes(obj[nome_obj]["id"]):
            if v["name"] in nomes:
                vf = next((x for x in v["viewFields"] if x["fieldMetadataId"] == tag_id), None)
                if vf and vf["isVisible"]:
                    alvos.append({"objeto": nome_obj, "visao": v, "viewField": vf})
    return alvos


def _faltando(obj, alvos, ocultar):
    """Visões esperadas que não foram achadas (nome diferente, ainda não criadas ou sem o campo-âncora visível)."""
    faltam = []
    for nome_obj, regras in DEPOIS_DE.items():
        achadas = [a for a in alvos if a["objeto"] == nome_obj]
        for chave in regras:
            if chave == "KANBAN":
                ok = any(a["visao"]["type"] == "KANBAN" for a in achadas)
            else:
                ok = any(a["visao"]["name"] == chave for a in achadas)
            if not ok:
                faltam.append(f"{nome_obj}: {chave!r} (sem a visão ou sem {' / '.join(regras[chave])} visível)")
    for nome_obj, nomes in OCULTAR.items():
        tag_id = obj[nome_obj]["campos"][CAMPO_TAG[nome_obj]]["id"]
        existentes = {v["name"]: v for v in visoes(obj[nome_obj]["id"])}
        for nome in nomes:
            v = existentes.get(nome)
            ja_oculta = v and not any(x["fieldMetadataId"] == tag_id and x["isVisible"] for x in v["viewFields"])
            if not v or (not ja_oculta and not any(a["visao"]["id"] == v["id"] for a in ocultar)):
                faltam.append(f"{nome_obj}: {nome!r} (visão não encontrada)")
    return faltam


def plano_visoes(obj):
    print("\n== visoes")
    _exigir_campos(obj)
    alvos, ocultar = _alvos_visoes(obj), _alvos_ocultar(obj)
    faltam = _faltando(obj, alvos, ocultar)
    for f in faltam:
        print(f"   FALTA {f}")
    for a in alvos:
        estado = "reposicionar" if a["viewField"] and a["viewField"]["isVisible"] else "mostrar"
        print(f"   {a['objeto']:16} {a['visao']['name'][:45]:45} depois de {a['depois_de']:22} {estado}")
    for a in ocultar:
        print(f"   {a['objeto']:16} {a['visao']['name'][:45]:45} ocultar (já está no Resumo)")
    for nome_obj in COLUNAS_LISTA:
        existe = any(v["name"] == NOME_LISTA for v in visoes(obj[nome_obj]["id"]))
        print(f"   {nome_obj:16} lista nova {NOME_LISTA!r}: {'já existe' if existe else 'a criar'}")
    return faltam


def _criar_view_field(vid, fid, upd):
    """Cria o viewField; sem resposta do servidor, procura se ele nasceu (para o desfazer achar)."""
    q = "mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }"
    try:
        return meta(q, {"i": {"viewId": vid, "fieldMetadataId": fid, **upd}})["createViewField"]["id"]
    except ErroRede:
        time.sleep(5)
        obj_id = next(o["id"] for o in objetos().values() if fid in {f["id"] for f in o["campos"].values()})
        existente = next((x for v in visoes(obj_id) if v["id"] == vid for x in v["viewFields"]
                          if x["fieldMetadataId"] == fid), None)
        if not existente:
            raise
        return existente["id"]


def aplicar_visoes(obj):
    if plano_visoes(obj):
        sys.exit("RECUSADO: faltam visões (acima). Rode antes o script do Resumo (campos + layout) "
                 "ou ajuste DEPOIS_DE/OCULTAR para os nomes deste ambiente.")
    if os.path.exists(registro("visoes")):
        sys.exit(f"RECUSADO: já existe {registro('visoes')} (rode o desfazer antes).")
    reg = {"ambiente": AMBIENTE, "alterados": [], "criados_vf": [], "listas": []}
    salvar("visoes", reg)
    for a in _alvos_visoes(obj):
        vf = a["viewField"]
        upd = {"isVisible": True, "position": a["position"]}
        if a["grupo"]:
            upd["viewFieldGroupId"] = a["grupo"]
        if vf:
            reg["alterados"].append({"id": vf["id"], "antes": {k: vf.get(k) for k in
                                                              ("isVisible", "position", "viewFieldGroupId")}})
            salvar("visoes", reg)
            meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                 {"i": {"id": vf["id"], "update": upd}})
        else:
            novo = _criar_view_field(a["visao"]["id"], obj[a["objeto"]]["campos"][CAMPO_TAG[a["objeto"]]]["id"], upd)
            reg["criados_vf"].append(novo)
            salvar("visoes", reg)
    for a in _alvos_ocultar(obj):
        vf = a["viewField"]
        reg["alterados"].append({"id": vf["id"], "antes": {k: vf.get(k) for k in
                                                          ("isVisible", "position", "viewFieldGroupId")}})
        salvar("visoes", reg)
        meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
             {"i": {"id": vf["id"], "update": {"isVisible": False}}})
    for nome_obj, colunas in COLUNAS_LISTA.items():
        if any(v["name"] == NOME_LISTA for v in visoes(obj[nome_obj]["id"])):
            continue
        campos = obj[nome_obj]["campos"]
        vid = str(uuid.uuid4())
        reg["listas"].append(vid)  # antes de criar: se a resposta se perder, o desfazer acha pelo id
        salvar("visoes", reg)
        meta("mutation($i:CreateViewInput!){ createView(input:$i){ id } }",
             {"i": {"id": vid, "name": NOME_LISTA, "objectMetadataId": obj[nome_obj]["id"], "type": "TABLE",
                    "icon": "IconAlertTriangle", "visibility": "WORKSPACE"}})
        # Filtro logo depois de criar: se cair no meio das colunas, a lista já não mostra tudo
        meta("mutation($i:CreateViewFilterInput!){ createViewFilter(input:$i){ id } }",
             {"i": {"viewId": vid, "fieldMetadataId": campos[CAMPO_TAG[nome_obj]]["id"], "operand": "CONTAINS",
                    "value": [TAG]}})
        # O Twenty pode criar colunas sozinho: as que não são da lista ficam ocultas
        auto = {x["fieldMetadataId"]: x for v in visoes(obj[nome_obj]["id"]) if v["id"] == vid
                for x in v["viewFields"]}
        quero = [campos[c]["id"] for c in colunas if c in campos]
        for i, fid in enumerate(quero):
            if fid in auto:
                meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                     {"i": {"id": auto[fid]["id"], "update": {"isVisible": True, "position": i}}})
            else:
                meta("mutation($i:CreateViewFieldInput!){ createViewField(input:$i){ id } }",
                     {"i": {"viewId": vid, "fieldMetadataId": fid, "isVisible": True, "position": i}})
        for fid, x in auto.items():
            if fid not in quero and x["isVisible"]:
                meta("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                     {"i": {"id": x["id"], "update": {"isVisible": False}}})
    salvar("visoes", reg)
    print("APLICADO (visoes).")


def desfazer_visoes(obj):
    reg = ler_registro("visoes")

    def tentar(q, v):
        try:
            meta(q, v)
        except ErroApi as e:
            if not e.nao_encontrado:
                raise

    for vid in reg["listas"]:
        tentar("mutation($id:String!){ destroyView(id:$id) }", {"id": vid})
    for vf in reg["criados_vf"]:
        tentar("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
               {"i": {"id": vf, "update": {"isVisible": False}}})
    for a in reg["alterados"]:
        antes = {k: v for k, v in a["antes"].items() if v is not None}
        tentar("mutation($i:UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
               {"i": {"id": a["id"], "update": antes}})
    arquivar("visoes")
    print("DESFEITO (visoes).")


# ----------------------------------------------------------------------------- etapa: carga
def calcular_carga():
    """{negócio: valor atual} dos que devem virar Direito creditório (análise MAIS RECENTE na etapa)."""
    analises = todos("analisesJuridicas", "id status createdAt negociacaoId", {"negociacaoId": {"is": "NOT_NULL"}})
    recente = {}
    for a in sorted(analises, key=lambda a: (a["createdAt"], a["id"]), reverse=True):
        recente.setdefault(a["negociacaoId"], a)
    alvo = {n for n, a in recente.items() if a["status"] == STATUS_DC}
    negocios = todos("negociacoes", "id name tipoRequisicao", {"id": {"in": sorted(alvo)}}) if alvo else []
    return {n["id"]: {"antes": n.get("tipoRequisicao"), "name": n.get("name")} for n in negocios
            if n.get("tipoRequisicao") != STATUS_DC}


def plano_carga(obj):
    print("\n== carga: \"Precatório / RPV\" = Direito creditório")
    if "tipoRequisicao" not in obj["negociacao"]["campos"]:
        sys.exit("RECUSADO: negociacao.tipoRequisicao não existe (rode o script do Resumo antes).")
    carga = calcular_carga()
    por_valor = {}
    for c in carga.values():
        por_valor[c["antes"] or "(vazio)"] = por_valor.get(c["antes"] or "(vazio)", 0) + 1
    print(f"   negócios a gravar: {len(carga)}  (hoje: {por_valor or '-'})")
    return carga


def aplicar_carga(obj):
    carga = plano_carga(obj)
    if os.path.exists(registro("carga")):
        sys.exit(f"RECUSADO: já existe {registro('carga')} (rode o desfazer antes).")
    if not carga:
        print("Nada a gravar (carga): nenhum registro criado.")
        return
    reg = {"ambiente": AMBIENTE, "antes": {i: c["antes"] for i, c in carga.items()}}
    salvar("carga", reg)  # valores anteriores guardados ANTES de gravar
    for lote in em_lotes(sorted(carga)):
        dados("mutation($f:NegociacaoFilterInput!,$d:NegociacaoUpdateInput!){ updateNegociacoes(filter:$f, data:$d){ id } }",
              {"f": {"id": {"in": lote}}, "d": {"tipoRequisicao": STATUS_DC}})
    print(f"APLICADO (carga): {len(carga)} negócios.")


def desfazer_carga(obj):
    reg = ler_registro("carga")
    ids = sorted(reg["antes"])
    # Só volta quem ainda está como a carga deixou (correção feita depois fica)
    atuais = {n["id"]: n.get("tipoRequisicao") for lote in em_lotes(ids)
              for n in todos("negociacoes", "id tipoRequisicao", {"id": {"in": lote}})}
    por_valor = {}
    for i in ids:
        if atuais.get(i) == STATUS_DC:
            por_valor.setdefault(reg["antes"][i], []).append(i)
    for valor, lista in por_valor.items():
        for lote in em_lotes(lista):
            dados("mutation($f:NegociacaoFilterInput!,$d:NegociacaoUpdateInput!){ updateNegociacoes(filter:$f, data:$d){ id } }",
                  {"f": {"id": {"in": lote}}, "d": {"tipoRequisicao": valor}})
    arquivar("carga")
    print(f"DESFEITO (carga): {sum(len(v) for v in por_valor.values())} negócios de volta.")


# ----------------------------------------------------------------------------- main
def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    obj = objetos()
    for nome in ("negociacao", "analiseJuridica"):
        if nome not in obj:
            sys.exit(f"RECUSADO: objeto {nome} não existe neste ambiente.")
    if modo == "plano":
        plano_campos(obj)
        if all((obj[n]["campos"].get(CAMPO_TAG[n]) or {}).get("isActive") for n in CAMPO_TAG):
            plano_visoes(obj)
        else:
            print("\n== visoes: depois da etapa campos")
        plano_carga(obj)
        return
    if modo not in ("aplicar", "desfazer") or len(sys.argv) < 3 or sys.argv[2] not in ETAPAS:
        sys.exit("uso: plano | aplicar <etapa> | desfazer <etapa>   (etapas: " + ", ".join(ETAPAS) + ")")
    etapa = sys.argv[2]
    if modo == "desfazer" and etapa == "campos" and os.path.exists(registro("visoes")):
        sys.exit("RECUSADO: desfaça antes a etapa visoes.")
    globals()[f"{modo}_{etapa}"](obj)


if __name__ == "__main__":
    main()
