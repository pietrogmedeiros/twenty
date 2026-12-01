"""Junta as conversas antigas de um caso na conversa da Negociação — SOMENTE NO TWENTY LOCAL.

A tela de chat passou a usar uma conversa só por caso (a da Negociação). Mensagens gravadas antes
nas conversas próprias da Análise Jurídica, Pós-compra, Direito creditório, Pagamento, Processo
administrativo ou Precatório ficariam invisíveis; este script as move para a conversa do negócio,
com a MESMA regra da tela (packages/twenty-front/src/modules/precatur-chat/constants/PrecaturChatThreadAnchors.ts):
  - ligado direto a uma negociação (campo "negociacao") -> conversa dela;
  - sem isso, ligado a um precatório com UM negócio só -> conversa desse negócio
    (a Análise Jurídica NÃO usa esse atalho: sem negócio, fica com a conversa própria);
  - precatório com vários negócios (vários credores) -> fica onde está.

Uso:  python -I twenty_local_unificar_chat.py plano|aplicar|desfazer
  plano    mostra o que mudaria, sem gravar
  aplicar  grava e guarda os destinos antigos em backups_twenty/chat_unificado_<data>.json
  desfazer volta os destinos do último backup
Recusa qualquer URL que não seja localhost.
"""
import datetime
import glob
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: este script só roda contra o Twenty local (localhost).")

MENSAGEM = "mensagemChat"
NEGOCIACAO = "negociacao"
PRECATORIO = "precatorio"
# Mesma tabela da tela (PRECATUR_CHAT_CASE_OBJECTS)
CASO = {
    "analiseJuridica": {"negocio": "negociacao"},
    "acompanhamentoPosCompra": {"negocio": "negociacao", "precatorio": "precatorio"},
    "direitoCreditorio": {"negocio": "negociacao", "precatorio": "precatorio"},
    "pagamento": {"negocio": "negociacao", "precatorio": "precatorio"},
    "processoAdministrativo": {"precatorio": "precatorio"},
    PRECATORIO: {},
}
PASTA_BACKUP = os.path.join(AQUI, "backups_twenty")


def gql(caminho, q, v=None):
    rq = urllib.request.Request(URL + caminho, data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        sys.exit(f"ERRO HTTP {e.code}: {e.read().decode()[:600]}")
    if r.get("errors"):
        sys.exit("ERRO: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
    return r["data"]


def objetos():
    d = gql("/metadata", '{ objects(paging:{first:200}) { edges { node { nameSingular namePlural '
                         'fields(paging:{first:300}) { edges { node { name isActive } } } } } } }')
    return {e["node"]["nameSingular"]: {
        "plural": e["node"]["namePlural"],
        "campos": {f["node"]["name"] for f in e["node"]["fields"]["edges"] if f["node"]["isActive"]},
    } for e in d["objects"]["edges"]}


def listar(plural, campos, filtro=None):
    registros, depois = [], None
    while True:
        d = gql("/graphql", f'query($f: {plural[0].upper() + plural[1:]}FilterInput, $a: String) '
                            f'{{ {plural}(filter: $f, first: 200, after: $a) {{ edges {{ node {{ {campos} }} }} '
                            f'pageInfo {{ hasNextPage endCursor }} }} }}', {"f": filtro or {}, "a": depois})
        bloco = d[plural]
        registros += [e["node"] for e in bloco["edges"]]
        if not bloco["pageInfo"]["hasNextPage"]:
            return registros
        depois = bloco["pageInfo"]["endCursor"]


def negocios_do_precatorio(meta, precatorio_id, cache):
    if precatorio_id not in cache:
        cache[precatorio_id] = listar(meta[NEGOCIACAO]["plural"], "id name", {"precatorioId": {"eq": precatorio_id}})
    return cache[precatorio_id]


def destino(meta, objeto, registro_id, cache_registros, cache_negocios):
    """(negocio_id, nome) da conversa do caso, ou None para ficar onde está."""
    regra = CASO[objeto]
    precatorio_id = None
    if objeto == PRECATORIO:
        precatorio_id = registro_id
    else:
        chave = (objeto, registro_id)
        if chave not in cache_registros:
            campos = ["id"]
            if regra.get("negocio") in meta[objeto]["campos"]:
                campos.append(f'{regra["negocio"]} {{ id name }}')
            if regra.get("precatorio") in meta[objeto]["campos"]:
                campos.append(f'{regra["precatorio"]} {{ id }}')
            achados = listar(meta[objeto]["plural"], " ".join(campos), {"id": {"eq": registro_id}})
            cache_registros[chave] = achados[0] if achados else None
        registro = cache_registros[chave]
        if registro is None:
            return None
        negocio = registro.get(regra.get("negocio") or "", None)
        if negocio and negocio.get("id"):
            return negocio["id"], negocio.get("name")
        precatorio = registro.get(regra.get("precatorio") or "", None)
        precatorio_id = precatorio.get("id") if precatorio else None
    if not precatorio_id:
        return None
    negocios = negocios_do_precatorio(meta, precatorio_id, cache_negocios)
    return (negocios[0]["id"], negocios[0].get("name")) if len(negocios) == 1 else None


def atualizar(meta, mensagem_id, dados):
    nome = MENSAGEM[0].upper() + MENSAGEM[1:]
    gql("/graphql", f"mutation($id: UUID!, $d: {nome}UpdateInput!) {{ update{nome}(id: $id, data: $d) {{ id }} }}",
        {"id": mensagem_id, "d": dados})


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    meta = objetos()
    if modo == "desfazer":
        backups = sorted(glob.glob(os.path.join(PASTA_BACKUP, "chat_unificado_*.json")))
        if not backups:
            sys.exit("Nenhum backup chat_unificado_*.json para desfazer.")
        antigos = json.load(open(backups[-1], encoding="utf-8"))
        for item in antigos:
            atualizar(meta, item["id"], {k: item[k] for k in ("targetObjectNameSingular", "targetRecordId", "targetRecordLabel")})
        print(f"{len(antigos)} mensagens voltaram ao destino antigo ({os.path.basename(backups[-1])}).")
        return

    mensagens = listar(meta[MENSAGEM]["plural"], "id targetObjectNameSingular targetRecordId targetRecordLabel")
    cache_registros, cache_negocios = {}, {}
    mover, ficam = [], {}
    for m in mensagens:
        objeto = m["targetObjectNameSingular"]
        if objeto not in CASO or not m["targetRecordId"]:
            continue
        alvo = destino(meta, objeto, m["targetRecordId"], cache_registros, cache_negocios)
        if alvo is None:
            ficam[objeto] = ficam.get(objeto, 0) + 1
            continue
        mover.append((m, alvo))

    por_objeto = {}
    for m, _ in mover:
        por_objeto[m["targetObjectNameSingular"]] = por_objeto.get(m["targetObjectNameSingular"], 0) + 1
    print(f"{len(mensagens)} mensagens no total; vão para a conversa do negócio: {len(mover)} {por_objeto}")
    print(f"ficam onde estão (sem negócio ou precatório com vários credores): {ficam}")
    if modo != "aplicar" or not mover:
        return

    os.makedirs(PASTA_BACKUP, exist_ok=True)
    arquivo = os.path.join(PASTA_BACKUP, f"chat_unificado_{datetime.datetime.now():%Y%m%d_%H%M%S}.json")
    json.dump([{k: m[k] for k in ("id", "targetObjectNameSingular", "targetRecordId", "targetRecordLabel")} for m, _ in mover],
              open(arquivo, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for m, (negocio_id, nome) in mover:
        atualizar(meta, m["id"], {"targetObjectNameSingular": NEGOCIACAO, "targetRecordId": negocio_id,
                                  "targetRecordLabel": nome or m["targetRecordLabel"]})
    print(f"{len(mover)} mensagens movidas. Backup: {arquivo}")


if __name__ == "__main__":
    main()
