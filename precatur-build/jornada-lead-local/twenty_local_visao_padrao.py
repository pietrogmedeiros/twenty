"""Faz o KANBAN ser a visão padrão (a que abre primeiro) dos pipelines.

O Twenty abre: visão da URL -> última visitada pelo usuário -> visão com key='INDEX' -> primeira.
A API não deixa trocar a key INDEX; então trocamos no banco: o Kanban vira INDEX e a tabela
"All ..." passa a ser uma visão comum (continua existindo e acessível pelo seletor de visões).

Uso:
  python -I twenty_local_visao_padrao.py plano    [objeto|todos] [--ambiente local|hml|prd]
  python -I twenty_local_visao_padrao.py aplicar  [objeto|todos] [--ambiente ...] [--sim]
  python -I twenty_local_visao_padrao.py desfazer [objeto|todos] [--ambiente ...] [--sim]   # usa o backup salvo
As visões são lidas pela API. No local o SQL roda no container twenty_pg; em HML/PRD o script só
GERA o arquivo .sql (e o de desfazer) para colar no console do banco, e mostra o comando que limpa o
cache de visões daquele workspace (sem FLUSHALL: o Redis é compartilhado entre HML e PRD).
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
BKP = os.path.join(PASTA_BACKUP, "visao_padrao_original.json")
OBJETOS = ["negociacao", "analiseJuridica", "acompanhamentoPosCompra", "direitoCreditorio",
           "pagamento", "precatorio", "processoAdministrativo"]  # Tarefas e demais ficam como estão


def gql(caminho, q, v=None):
    rq = urllib.request.Request(URL + caminho, data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        sys.exit(f"ERRO HTTP {e.code}: {e.read().decode()[:400]}")
    if r.get("errors"):
        sys.exit("ERRO: " + json.dumps(r["errors"], ensure_ascii=False)[:400])
    return r["data"]


def sql_local(q):
    r = subprocess.run(["docker", "exec", "-i", "twenty_pg", "psql", "-U", "postgres", "-d", "default", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1"],
                       input=q, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()


# Campo de etapa de cada funil: com mais de um Kanban, vale o agrupado por ele
# (ex.: no HML a Análise tem "por Risco" antes de "por Status").
CAMPO_ETAPA = {"analiseJuridica": "status", "negociacao": "status", "acompanhamentoPosCompra": "etapa",
               "direitoCreditorio": "etapa"}


def ids_objetos():
    d = gql("/metadata", "{ objects(paging:{first:200}) { edges { node { id nameSingular "
                         "fields(paging:{first:500}) { edges { node { id name } } } } } } }")
    return {e["node"]["nameSingular"]: (e["node"]["id"], {f["node"]["name"]: f["node"]["id"] for f in e["node"]["fields"]["edges"]})
            for e in d["objects"]["edges"]}


def descobrir(obj, obj_id, campos):
    vs = gql("/metadata", "query($o: String){ getViews(objectMetadataId: $o) { id name type key position mainGroupByFieldMetadataId } }",
             {"o": obj_id})["getViews"]
    vs = sorted([v for v in vs if v["type"] in ("TABLE", "KANBAN")], key=lambda v: (v["position"], v["name"]))
    indice = next((v for v in vs if v["key"] == "INDEX"), None)
    kanbans = [v for v in vs if v["type"] == "KANBAN"]
    etapa_id = campos.get(CAMPO_ETAPA.get(obj, ""))
    kanban = next((v for v in kanbans if etapa_id and v["mainGroupByFieldMetadataId"] == etapa_id), kanbans[0] if kanbans else None)
    return indice, kanban


def workspace_id():
    """A chave (JWT) carrega o workspaceId; a API não o expõe para chaves de API."""
    import base64
    carga = cfg["TWENTY_API_KEY"].split(".")[1]
    carga += "=" * (-len(carga) % 4)
    return json.loads(base64.urlsafe_b64decode(carga))["workspaceId"]


def troca(sai, entra):
    """SQL que tira a INDEX de `sai` e dá a `entra` (numa transação; confere se a troca é a esperada)."""
    return f"""begin;
update core."view" set key = NULL where id = '{sai}' and key = 'INDEX';
update core."view" set key = 'INDEX' where id = '{entra}';
commit;
"""


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    alvo = sys.argv[2] if len(sys.argv) > 2 else "todos"
    objs = OBJETOS if alvo == "todos" else [alvo]
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    ids = ids_objetos()
    blocos = []
    for obj in objs:
        if obj not in ids:
            print(f"{obj}: objeto não existe neste ambiente"); continue
        indice, kanban = descobrir(obj, *ids[obj])
        if modo == "desfazer":
            if obj not in bkp:
                print(f"{obj}: sem backup"); continue
            b = bkp[obj]
            blocos.append(f"-- {obj}: volta o padrão para a tabela\n" + troca(b["kanban"], b["indice"]))
            print(f"{obj}: volta ao original (padrão = tabela)"); continue
        if not kanban:
            print(f"{obj}: sem visão Kanban; nada a fazer"); continue
        if kanban["key"] == "INDEX":
            print(f"{obj}: o Kanban '{kanban['name']}' já é o padrão"); continue
        if not indice:
            print(f"{obj}: nenhuma visão é INDEX hoje; o Kanban '{kanban['name']}' passaria a ser")
        else:
            print(f"{obj}: padrão '{indice['name']}' (tabela) -> '{kanban['name']}' (kanban)")
        if modo != "aplicar":
            continue
        if obj not in bkp and indice:
            bkp[obj] = {"indice": indice["id"], "kanban": kanban["id"], "quando": datetime.now().isoformat(timespec="seconds")}
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        blocos.append(f"-- {obj}: '{indice['name'] if indice else '-'}' -> '{kanban['name']}'\n"
                      + troca(indice["id"] if indice else "00000000-0000-0000-0000-000000000000", kanban["id"]))
    if modo == "plano" or not blocos:
        return
    if AMBIENTE == "local":
        for b in blocos:
            sql_local(b)
        subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)
        print("aplicado no local; cache do Redis limpo (o servidor leva até ~30 s para reler)")
        return
    arq = os.path.join(PASTA_BACKUP, f"visao_padrao_{modo}_{datetime.now():%Y%m%d_%H%M%S}.sql")
    open(arq, "w", encoding="utf-8").write(f"-- {AMBIENTE}: visão padrão ({modo}). Colar no console do Postgres.\n\n" + "\n".join(blocos))
    ws = workspace_id()
    print(f"\nSQL gerado (não foi executado): {arq}")
    print("Depois de colar o SQL, limpe só o cache de visões deste workspace, no console do serviço do Twenty do ambiente:")
    print(f"  yarn command:prod cache:flush --namespace engine:workspace --pattern 'flat-maps:view:{ws}*'")


if __name__ == "__main__":
    main()
