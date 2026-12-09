"""Perdido no comercial e negócio recuperado (combinado com o Victor em 09/12/2026).

Regra (PrecaturJuridicoCommercialLossService):
  - o comercial deu Perdido -> a análise sai de qualquer etapa (inclusive Aprovado / Com ressalvas) para
    "Perdido no comercial" e guarda em etapaAntesPerdaComercial a etapa em que estava; a decisão jurídica
    do negócio NÃO muda;
  - o negócio saiu de Perdido -> a análise volta para a etapa guardada (aprovada volta aprovada) e o negócio
    ganha a tag "Recuperado" (aparece no card do Kanban);
  - Reprovado continua separado (decisão do jurídico, exige motivo, manda o negócio para Perdido).

O que faz (modo aplicar), idempotente:
  1. analiseJuridica.status ganha PERDIDO_COMERCIAL ("Perdido no comercial"), depois de REPROVADO.
  2. analiseJuridica ganha etapaAntesPerdaComercial (texto, preenchido pelo sistema).
  3. negociacao.tags ganha RECUPERADO ("Recuperado", verde).
Sem 1 e 2 o servidor não mexe na análise (a gravação é recusada e só fica no log); sem 3 só falta a tag.
Pode rodar antes ou depois do deploy do código.

Uso:  python -I twenty_local_perdido_comercial.py plano|aplicar|desfazer --ambiente hml|prd [--sim]
O desfazer só remove opção/campo que nenhum registro esteja usando.
Backup das opções em backups_twenty/<amb>/perdido_comercial_antes.json.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
KEY = cfg["TWENTY_API_KEY"]
BKP = os.path.join(PASTA_BACKUP, "perdido_comercial_antes.json")

# (objeto, plural REST, campo, depois_de, opção nova)
OPCOES = [
    ("analiseJuridica", "analisesJuridicas", "status", "REPROVADO",
     {"label": "Perdido no comercial", "value": "PERDIDO_COMERCIAL", "color": "gray"}),
    ("negociacao", "negociacoes", "tags", None,
     {"label": "Recuperado", "value": "RECUPERADO", "color": "green"}),
]
CAMPO = {"objeto": "analiseJuridica", "plural": "analisesJuridicas", "name": "etapaAntesPerdaComercial",
         "type": "TEXT", "label": "Etapa antes da perda comercial", "icon": "IconHistory",
         "description": "Preenchido pelo sistema quando o comercial perde o negócio: a análise volta para esta "
                        "etapa se o negócio for recuperado."}


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def gql(q, v=None):
    return http("POST", "/metadata", {"query": q, "variables": v or {}})


def metadados():
    r = gql('{ objects(paging:{first:300}) { edges { node { id nameSingular fields(paging:{first:400}) { edges { node { id name options } } } } } } }')
    if "errors" in r:
        raise SystemExit("ERRO ao ler metadados: " + str(r["errors"])[:400])
    objetos, campos = {}, {}
    for e in r["data"]["objects"]["edges"]:
        objetos[e["node"]["nameSingular"]] = e["node"]["id"]
        for f in e["node"]["fields"]["edges"]:
            campos[(e["node"]["nameSingular"], f["node"]["name"])] = f["node"]
    return objetos, campos


def com_nova(opcoes, depois_de, nova):
    if any(o["value"] == nova["value"] for o in opcoes):
        return None
    ordenadas = [dict(o) for o in sorted(opcoes, key=lambda o: o["position"])]
    if depois_de is None:
        ordenadas.append(dict(nova))
    else:
        if not any(o["value"] == depois_de for o in ordenadas):
            raise SystemExit(f"falta a opção {depois_de}")
        i = next(i for i, o in enumerate(ordenadas) if o["value"] == depois_de)
        ordenadas.insert(i + 1, dict(nova))
    for i, o in enumerate(ordenadas):
        o["position"] = i
    return ordenadas


def em_uso(plural, filtro):
    r = http("GET", f"/rest/{plural}?limit=1&filter=" + urllib.parse.quote(filtro))
    return bool((r.get("data") or {}).get(plural))


def gravar_opcoes(fid, opcoes):
    r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
            {"i": {"id": fid, "update": {"options": opcoes}}})
    if "errors" in r:
        raise SystemExit("ERRO ao gravar opções: " + str(r["errors"])[:400])


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer"):
        sys.exit(__doc__)
    print(f"ambiente: {AMBIENTE} ({URL})")
    objetos, campos = metadados()
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}

    for objeto, plural, campo, depois_de, nova in OPCOES:
        f = campos.get((objeto, campo))
        if not f:
            print(f"{objeto}.{campo}: não existe neste workspace (pula)")
            continue
        tem = any(o["value"] == nova["value"] for o in f["options"])
        if modo == "desfazer":
            if not tem:
                print(f"{objeto}.{campo}: {nova['value']} já não existe")
                continue
            filtro = f"{campo}[containsAny]:[\"{nova['value']}\"]" if campo == "tags" else f"{campo}[eq]:{nova['value']}"
            if em_uso(plural, filtro):
                print(f"{objeto}.{campo}: {nova['value']} está em uso — NÃO removido")
                continue
            restantes = [dict(o) for o in sorted(f["options"], key=lambda o: o["position"]) if o["value"] != nova["value"]]
            for i, o in enumerate(restantes):
                o["position"] = i
            gravar_opcoes(f["id"], restantes)
            print(f"{objeto}.{campo}: {nova['value']} removido")
            continue
        opcoes = com_nova(f["options"], depois_de, nova)
        if opcoes is None:
            print(f"{objeto}.{campo}: {nova['value']} já existe")
            continue
        print(f"{objeto}.{campo}: + {nova['label']} -> " + " | ".join(o["label"] for o in opcoes))
        if modo == "aplicar":
            bkp.setdefault(f"{objeto}.{campo}", {"options": f["options"], "quando": datetime.now().isoformat(timespec="seconds")})
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            gravar_opcoes(f["id"], opcoes)
            print("    ok")

    existente = campos.get((CAMPO["objeto"], CAMPO["name"]))
    if modo == "desfazer":
        if not existente:
            print(f"{CAMPO['objeto']}.{CAMPO['name']}: já não existe")
        elif em_uso(CAMPO["plural"], f"{CAMPO['name']}[is]:NOT_NULL"):
            print(f"{CAMPO['objeto']}.{CAMPO['name']}: em uso — NÃO removido")
        else:
            gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                {"i": {"id": existente["id"], "update": {"isActive": False}}})
            r = gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": existente["id"]}})
            print(f"{CAMPO['objeto']}.{CAMPO['name']}: removido", json.dumps(r, ensure_ascii=False)[:200])
        return
    if existente:
        print(f"{CAMPO['objeto']}.{CAMPO['name']}: já existe")
        return
    print(f"{CAMPO['objeto']}.{CAMPO['name']}: a criar ({CAMPO['type']})")
    if modo == "aplicar":
        campo = {"objectMetadataId": objetos[CAMPO["objeto"]], "type": CAMPO["type"], "name": CAMPO["name"],
                 "label": CAMPO["label"], "description": CAMPO["description"], "icon": CAMPO["icon"]}
        r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": campo}})
        if "errors" in r:
            raise SystemExit("ERRO ao criar o campo: " + str(r["errors"])[:400])
        print("    ok")


if __name__ == "__main__":
    main()
