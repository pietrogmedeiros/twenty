"""Cria o objeto "Lote de migração" (loteMigracao), que a tela /migracao lê.

Uso:  /usr/bin/python3 -I criar_objeto_lotes.py plano|aplicar --ambiente hml|prd [--sim]
      /usr/bin/python3 -I criar_objeto_lotes.py exemplo|limpar-exemplo --ambiente hml --sim
  exemplo         cria lotes fictícios (marcados "EXEMPLO") para ver a tela; só no HML ou local
  limpar-exemplo  apaga esses lotes fictícios
O script de migração grava um registro por lote (50 negócios cada), com contagens e erros.
Usa as chaves .twenty.<ambiente>.env da pasta jornada-lead-local (ver _ambiente.py de lá).
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, "..", "jornada-lead-local"))
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, _ = carregar()
KEY = cfg["TWENTY_API_KEY"]

OBJETO = {
    "nameSingular": "loteMigracao", "namePlural": "lotesMigracao",
    "labelSingular": "Lote de migração", "labelPlural": "Lotes de migração",
    "icon": "IconDatabase", "description": "Andamento da migração do Bitrix, um registro por lote (tela /migracao).",
}
STATUS = [("PENDENTE", "Pendente", "gray"), ("EM_ANDAMENTO", "Em andamento", "blue"), ("CONCLUIDO", "Concluído", "green"),
          ("COM_ERROS", "Com erros", "orange"), ("FALHOU", "Falhou", "red")]
CAMPOS = [
    ("numero", "Número", "NUMBER", None),
    ("status", "Status", "SELECT", STATUS),
    ("funil", "Funil", "TEXT", None),
    ("negociosTotal", "Negócios no lote", "NUMBER", None),
    ("negociosOk", "Negócios migrados", "NUMBER", None),
    ("negociosErro", "Negócios com erro", "NUMBER", None),
    ("comentarios", "Comentários", "NUMBER", None),
    ("arquivos", "Arquivos", "NUMBER", None),
    ("arquivosErro", "Arquivos com erro", "NUMBER", None),
    ("bytes", "Bytes transferidos", "NUMBER", None),
    ("iniciadoEm", "Iniciado em", "DATE_TIME", None),
    ("concluidoEm", "Concluído em", "DATE_TIME", None),
    ("erros", "Erros", "TEXT", None),
]


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:500]]}


def gql(q, v=None):
    return http("POST", "/metadata", {"query": q, "variables": v or {}})


def estado():
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:200}) { edges { node { name } } } } } } }')
    for e in r["data"]["objects"]["edges"]:
        if e["node"]["nameSingular"] == OBJETO["nameSingular"]:
            return e["node"]["id"], {f["node"]["name"] for f in e["node"]["fields"]["edges"]}
    return None, set()


def aplicar(modo):
    obj_id, existentes = estado()
    print("objeto loteMigracao:", "já existe" if obj_id else "será criado")
    faltando = [c for c in CAMPOS if c[0] not in existentes]
    print("campos a criar:", [c[0] for c in faltando])
    if modo == "plano":
        return
    if not obj_id:
        r = gql("mutation($o: CreateObjectInput!){ createOneObject(input:{object:$o}){ id } }", {"o": OBJETO})
        if "errors" in r:
            sys.exit("ERRO objeto: " + str(r["errors"])[:400])
        obj_id = r["data"]["createOneObject"]["id"]
        print("  objeto criado")
    for nome, rotulo, tipo, opcoes in faltando:
        campo = {"objectMetadataId": obj_id, "name": nome, "label": rotulo, "type": tipo, "isNullable": True}
        if opcoes:
            campo["options"] = [{"value": v, "label": l, "color": c, "position": i} for i, (v, l, c) in enumerate(opcoes)]
            campo["defaultValue"] = "'PENDENTE'"
        r = gql("mutation($f: CreateFieldInput!){ createOneField(input:{field:$f}){ id } }", {"f": campo})
        print(f"  {nome}:", "ERRO " + str(r["errors"])[:300] if "errors" in r else "criado")


def exemplo(limpar):
    if AMBIENTE not in ("hml", "local"):
        sys.exit("RECUSADO: lotes de exemplo só no HML ou no local.")
    existentes = http("GET", "/rest/lotesMigracao?limit=200").get("data", {}).get("lotesMigracao", [])
    marcados = [l for l in existentes if (l.get("name") or "").startswith("EXEMPLO")]
    if limpar:
        for l in marcados:
            http("DELETE", f"/rest/lotesMigracao/{l['id']}")
        print(f"{len(marcados)} lotes de exemplo apagados")
        return
    if marcados:
        sys.exit(f"já existem {len(marcados)} lotes de exemplo; rode limpar-exemplo antes")
    inicio = datetime.now(timezone.utc) - timedelta(minutes=40)
    iso = lambda d: d.isoformat(timespec="seconds").replace("+00:00", "Z")  # noqa: E731
    lotes = []
    for n in range(1, 13):
        ini = inicio + timedelta(minutes=4 * (n - 1))
        base = {"name": f"EXEMPLO lote {n:03d}", "numero": n, "funil": "Pipeline padrão" if n < 11 else "Filial Salvador",
                "negociosTotal": 50, "negociosOk": 0, "negociosErro": 0, "comentarios": 0, "arquivos": 0,
                "arquivosErro": 0, "bytes": 0}
        if n <= 9:
            erro = 2 if n == 4 else 0
            base.update({"status": "COM_ERROS" if erro else "CONCLUIDO", "negociosOk": 50 - erro, "negociosErro": erro,
                         "comentarios": 40 + n, "arquivos": 280 + 7 * n, "arquivosErro": 1 if n == 7 else 0,
                         "bytes": (1.2 + n / 10) * 1024 ** 3, "iniciadoEm": iso(ini), "concluidoEm": iso(ini + timedelta(minutes=4))})
            if erro:
                base["erros"] = "Negócio 1391: contato sem nome\nNegócio 1402: etapa 'URGENTE' sem de-para"
            if n == 7:
                base["status"] = "COM_ERROS"
                base["erros"] = "Arquivo 88213 (Ofício.pdf): download expirou, tentar de novo"
        elif n == 10:
            base.update({"status": "EM_ANDAMENTO", "negociosOk": 23, "comentarios": 18, "arquivos": 120,
                         "bytes": 0.6 * 1024 ** 3, "iniciadoEm": iso(ini)})
        else:
            base["status"] = "PENDENTE"
        lotes.append(base)
    for l in lotes:
        r = http("POST", "/rest/lotesMigracao", l)
        if "errors" in r:
            sys.exit("ERRO: " + str(r["errors"])[:300])
    print(f"{len(lotes)} lotes de exemplo criados")


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo in ("plano", "aplicar"):
        aplicar(modo)
    elif modo in ("exemplo", "limpar-exemplo"):
        exemplo(modo == "limpar-exemplo")
    else:
        sys.exit(__doc__)
