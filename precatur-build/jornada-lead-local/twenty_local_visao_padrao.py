"""Faz o KANBAN ser a visão padrão (a que abre primeiro) dos pipelines — SOMENTE NO BANCO LOCAL.

O Twenty abre: visão da URL -> última visitada pelo usuário -> visão com key='INDEX' -> primeira.
A API não deixa trocar a key INDEX; então trocamos no banco: o Kanban vira INDEX e a tabela
"All ..." passa a ser uma visão comum (continua existindo e acessível pelo seletor de visões).

Uso:
  python -I twenty_local_visao_padrao.py plano    [objeto|todos]
  python -I twenty_local_visao_padrao.py aplicar  [objeto|todos]
  python -I twenty_local_visao_padrao.py desfazer [objeto|todos]   # usa o backup salvo
Só mexe no container local twenty_pg.
"""
import json
import os
import subprocess
import sys
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
BKP = os.path.join(AQUI, "backups_twenty", "visao_padrao_original.json")
OBJETOS = ["negociacao", "analiseJuridica", "acompanhamentoPosCompra", "direitoCreditorio",
           "pagamento", "precatorio", "processoAdministrativo"]  # Tarefas e demais ficam como estão


def sql(q):
    r = subprocess.run(["docker", "exec", "-i", "twenty_pg", "psql", "-U", "postgres", "-d", "default", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1"],
                       input=q, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()


def descobrir(obj):
    linhas = sql(f"""
      select v.id, v.name, v.type, coalesce(v.key::text,''), v.position
      from core."view" v join core."objectMetadata" o on o.id = v."objectMetadataId"
      where o."nameSingular" = '{obj}' and v."deletedAt" is null and v.type in ('TABLE','KANBAN')
      order by v.position, v.name""").splitlines()
    vs = [dict(zip(("id", "nome", "tipo", "key", "pos"), l.split("|"))) for l in linhas if l]
    indice = next((v for v in vs if v["key"] == "INDEX"), None)
    kanban = next((v for v in vs if v["tipo"] == "KANBAN"), None)
    return indice, kanban


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    alvo = sys.argv[2] if len(sys.argv) > 2 else "todos"
    objs = OBJETOS if alvo == "todos" else [alvo]
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    for obj in objs:
        indice, kanban = descobrir(obj)
        if modo == "desfazer":
            if obj not in bkp:
                print(f"{obj}: sem backup"); continue
            b = bkp[obj]
            sql(f"""begin;
              update core."view" set key = NULL where id = '{b['kanban']}';
              update core."view" set key = 'INDEX' where id = '{b['indice']}';
              commit;""")
            print(f"{obj}: voltou ao original (padrão = tabela)"); continue
        if not kanban:
            print(f"{obj}: sem visão Kanban; nada a fazer"); continue
        if kanban["key"] == "INDEX":
            print(f"{obj}: o Kanban '{kanban['nome']}' já é o padrão"); continue
        print(f"{obj}: padrão '{indice['nome']}' (tabela) -> '{kanban['nome']}' (kanban)")
        if modo != "aplicar":
            continue
        if obj not in bkp:
            bkp[obj] = {"indice": indice["id"], "kanban": kanban["id"], "quando": datetime.now().isoformat(timespec="seconds")}
            os.makedirs(os.path.dirname(BKP), exist_ok=True)
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        sql(f"""begin;
          update core."view" set key = NULL where id = '{indice['id']}';
          update core."view" set key = 'INDEX' where id = '{kanban['id']}';
          commit;""")
    if modo != "plano":
        subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)
        print("cache do Redis limpo (o servidor leva até ~30 s para reler)")


if __name__ == "__main__":
    main()
