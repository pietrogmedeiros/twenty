"""Junta as conversas antigas de um caso na conversa da Negociação. Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

A tela de chat passou a usar uma conversa só por caso (a da Negociação). Mensagens gravadas antes
nas conversas próprias da Análise Jurídica, Pós-compra, Direito creditório, Pagamento, Processo
administrativo ou Precatório ficariam invisíveis; este script as move para a conversa do negócio,
com a MESMA regra da tela (packages/twenty-front/src/modules/precatur-chat/constants/PrecaturChatThreadAnchors.ts):
  - ligado direto a uma negociação (campo "negociacao") -> conversa dela;
  - sem isso, ligado a um precatório com UM negócio só -> conversa desse negócio
    (a Análise Jurídica NÃO usa esse atalho: sem negócio, fica com a conversa própria);
  - precatório com vários negócios (vários credores) -> fica onde está.

Leituras (contador de não lidas): cada leituraChat guarda, por membro e conversa, um "lido até".
Ao juntar, o "lido até" do membro na conversa do negócio passa a ser logo antes da primeira mensagem
que ele de fato não tinha lido (em qualquer das conversas de origem); se leu tudo, o maior "lido até".
Nunca some uma não lida; no máximo alguma já lida volta a aparecer como não lida. Quem só tinha
leitura na conversa antiga ganha uma leitura na do negócio. As leituras antigas ficam como estão.

Uso:  python -I twenty_local_unificar_chat.py plano|aplicar|desfazer [--ambiente local|hml|prd] [--sim]
  plano    mostra o que mudaria, sem gravar
  aplicar  grava e guarda o estado anterior (mensagens e leituras) em <backups>/chat_unificado_<data>.json
  desfazer volta mensagens e leituras do último backup
Fora do local, gravar exige --sim (ver _ambiente.py).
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
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

MENSAGEM = "mensagemChat"
LEITURA = "leituraChat"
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
PASTA_BACKUP = PASTA_BACKUP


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


def _tipo(objeto):
    return objeto[0].upper() + objeto[1:]


def atualizar(meta, registro_id, dados, objeto=MENSAGEM):
    nome = _tipo(objeto)
    gql("/graphql", f"mutation($id: UUID!, $d: {nome}UpdateInput!) {{ update{nome}(id: $id, data: $d) {{ id }} }}",
        {"id": registro_id, "d": dados})


def criar_leitura(dados):
    nome = _tipo(LEITURA)
    return gql("/graphql", f"mutation($d: {nome}CreateInput!) {{ create{nome}(data: $d) {{ id }} }}", {"d": dados})[f"create{nome}"]["id"]


def apagar_leitura(leitura_id):
    nome = _tipo(LEITURA)
    gql("/graphql", f"mutation($id: UUID!) {{ delete{nome}(id: $id) {{ id }} }}", {"id": leitura_id})


def ms(iso):
    return int(datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def iso(milis):
    return datetime.datetime.fromtimestamp(milis / 1000, tz=datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def planejar_leituras(meta, mensagens, mover):
    """Novo "lido até" de cada membro em cada conversa de negócio que recebe mensagens.
    Devolve (atualizar: [(leitura, novo_iso)], criar: [dados])."""
    if LEITURA not in meta:
        print("objeto leituraChat não existe neste workspace: leituras não mexidas")
        return [], []
    leituras = listar(meta[LEITURA]["plural"], "id workspaceMemberId targetObjectNameSingular targetRecordId lastReadAt")
    chave = lambda o, i: (o, i)  # noqa: E731
    # Conversa final de cada mensagem e conversa de origem
    destino_de = {m["id"]: (NEGOCIACAO, alvo[0]) for m, alvo in mover}
    fontes_por_destino = {}
    for m, alvo in mover:
        fontes_por_destino.setdefault((NEGOCIACAO, alvo[0]), set()).add(chave(m["targetObjectNameSingular"], m["targetRecordId"]))
    if not fontes_por_destino:
        return [], []
    msgs_por_destino = {}
    for m in mensagens:
        origem = chave(m["targetObjectNameSingular"], m["targetRecordId"])
        final = destino_de.get(m["id"], origem)
        if final in fontes_por_destino:
            msgs_por_destino.setdefault(final, []).append((ms(m["createdAt"]), origem, (m.get("createdBy") or {}).get("workspaceMemberId")))
    lido = {}  # (membro, conversa) -> maior lastReadAt em ms
    leitura_no_destino = {}  # (membro, conversa do negócio) -> leitura mais recente
    for l in leituras:
        if not l.get("lastReadAt") or not l.get("workspaceMemberId"):
            continue
        k = (l["workspaceMemberId"], chave(l["targetObjectNameSingular"], l["targetRecordId"]))
        lido[k] = max(lido.get(k, 0), ms(l["lastReadAt"]))
        if k[1] in fontes_por_destino:
            atual = leitura_no_destino.get(k)
            if atual is None or ms(atual["lastReadAt"]) < ms(l["lastReadAt"]):
                leitura_no_destino[k] = l
    atualizar_l, criar_l = [], []
    for destino, fontes in fontes_por_destino.items():
        conversas = fontes | {destino}
        membros = {membro for (membro, conv) in lido if conv in conversas}
        msgs = sorted(msgs_por_destino.get(destino, []))
        for membro in membros:
            primeira_nao_lida = next((t for t, origem, autor in msgs
                                      if autor != membro and t > lido.get((membro, origem), 0)), None)
            novo = (primeira_nao_lida - 1) if primeira_nao_lida is not None else max(lido.get((membro, c), 0) for c in conversas)
            existente = leitura_no_destino.get((membro, destino))
            if existente:
                if ms(existente["lastReadAt"]) != novo:
                    atualizar_l.append((existente, iso(novo)))
            elif novo > 0:
                criar_l.append({"workspaceMemberId": membro, "targetObjectNameSingular": destino[0],
                                "targetRecordId": destino[1], "lastReadAt": iso(novo)})
    return atualizar_l, criar_l


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    meta = objetos()
    if modo == "desfazer":
        backups = sorted(glob.glob(os.path.join(PASTA_BACKUP, "chat_unificado_*.json")))
        if not backups:
            sys.exit("Nenhum backup chat_unificado_*.json para desfazer.")
        antigos = json.load(open(backups[-1], encoding="utf-8"))
        if isinstance(antigos, list):  # backup antigo, só com mensagens
            antigos = {"mensagens": antigos, "leituras_atualizadas": [], "leituras_criadas": []}
        for item in antigos["mensagens"]:
            atualizar(meta, item["id"], {k: item[k] for k in ("targetObjectNameSingular", "targetRecordId", "targetRecordLabel")})
        for item in antigos["leituras_atualizadas"]:
            atualizar(meta, item["id"], {"lastReadAt": item["lastReadAt"]}, LEITURA)
        for leitura_id in antigos["leituras_criadas"]:
            apagar_leitura(leitura_id)
        print(f"{len(antigos['mensagens'])} mensagens voltaram ao destino antigo; "
              f"{len(antigos['leituras_atualizadas'])} leituras restauradas e {len(antigos['leituras_criadas'])} apagadas "
              f"({os.path.basename(backups[-1])}).")
        return

    mensagens = listar(meta[MENSAGEM]["plural"], "id createdAt createdBy { workspaceMemberId } targetObjectNameSingular targetRecordId targetRecordLabel")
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
    leituras_atualizar, leituras_criar = planejar_leituras(meta, mensagens, mover)
    print(f"leituras (contador de não lidas): {len(leituras_atualizar)} a ajustar, {len(leituras_criar)} a criar")
    if modo != "aplicar" or not mover:
        return

    os.makedirs(PASTA_BACKUP, exist_ok=True)
    arquivo = os.path.join(PASTA_BACKUP, f"chat_unificado_{datetime.datetime.now():%Y%m%d_%H%M%S}.json")
    backup = {
        "mensagens": [{k: m[k] for k in ("id", "targetObjectNameSingular", "targetRecordId", "targetRecordLabel")} for m, _ in mover],
        "leituras_atualizadas": [{"id": l["id"], "lastReadAt": l["lastReadAt"]} for l, _ in leituras_atualizar],
        "leituras_criadas": [],
    }

    def salvar():
        json.dump(backup, open(arquivo, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    salvar()
    for m, (negocio_id, nome) in mover:
        atualizar(meta, m["id"], {"targetObjectNameSingular": NEGOCIACAO, "targetRecordId": negocio_id,
                                  "targetRecordLabel": nome or m["targetRecordLabel"]})
    for leitura, novo in leituras_atualizar:
        atualizar(meta, leitura["id"], {"lastReadAt": novo}, LEITURA)
    for dados in leituras_criar:
        backup["leituras_criadas"].append(criar_leitura(dados))
        salvar()  # cada leitura criada já entra no backup, para o desfazer achar mesmo se parar no meio
    print(f"{len(mover)} mensagens movidas; {len(leituras_atualizar)} leituras ajustadas e {len(leituras_criar)} criadas. Backup: {arquivo}")


if __name__ == "__main__":
    main()
