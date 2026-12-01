"""Cria a etapa "Pré-análise finalizada" no Twenty LOCAL (localhost) — dados, não código.

O que faz (modo aplicar):
  1. Análise Jurídica > status: nova opção PRE_ANALISE_FINALIZADA (depois de Direito creditório)
  2. Negociação > decisaoJuridica: nova opção PRE_ANALISE_FINALIZADA (depois de Aguardando)
  3. Análise Jurídica: campo novo "Deságio aplicado %" (desagioAplicado)
  4. Regras de etapa: PRE_ANALISE_FINALIZADA exige Cálculo atualizado + Deságio aplicado;
     APROVADO e COM_RESSALVAS exigem os documentos da Due (fecha o atalho Pré-análise → Aprovado).

Uso:  python -I twenty_local_pre_analise_finalizada.py plano|aplicar|desfazer
O desfazer remove as regras criadas e as duas opções (se nenhum registro usar). O campo novo fica
(para removê-lo: Configurações > Modelo de dados). Recusa qualquer URL que não seja localhost.
Backup do estado anterior em backups_twenty/pre_analise_finalizada_antes.json.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: este script só roda contra o Twenty local (localhost).")
KEY = cfg["TWENTY_API_KEY"]
BKP = os.path.join(AQUI, "backups_twenty", "pre_analise_finalizada_antes.json")
NOVO = "PRE_ANALISE_FINALIZADA"
DOCS_DUE = ["documento:PROCESSO_PRECATORIO", "documento:DOCUMENTO_PESSOAL"]

REGRAS = [
    ("PRE_ANALISE_FINALIZADA", ["calculoAtualizadoValor", "desagioAplicado"], "Análise Jurídica → Pré-análise finalizada (valor e deságio)"),
    ("APROVADO", DOCS_DUE, "Análise Jurídica → Aprovado (documentos)"),
    ("COM_RESSALVAS", DOCS_DUE, "Análise Jurídica → Com ressalvas (documentos)"),
]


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


def campo(objeto, nome):
    r = gql('{ objects(paging:{first:200}) { edges { node { id nameSingular fields(paging:{first:300}) { edges { node { id name label type options } } } } } } }')
    for e in r["data"]["objects"]["edges"]:
        if e["node"]["nameSingular"] == objeto:
            for f in e["node"]["fields"]["edges"]:
                if f["node"]["name"] == nome:
                    return e["node"]["id"], f["node"]
            return e["node"]["id"], None
    raise SystemExit(f"objeto {objeto} não encontrado")


def com_opcao(opcoes, depois_de, novo_rotulo, cor):
    if any(o["value"] == NOVO for o in opcoes):
        return None
    ordenadas = sorted(opcoes, key=lambda o: o["position"])
    saida = []
    for o in ordenadas:
        saida.append(dict(o))
        if o["value"] == depois_de:
            saida.append({"label": novo_rotulo, "value": NOVO, "color": cor, "position": 0})
    for i, o in enumerate(saida):
        o["position"] = i
    return saida


def sem_opcao(opcoes):
    if not any(o["value"] == NOVO for o in opcoes):
        return None
    saida = [dict(o) for o in sorted(opcoes, key=lambda o: o["position"]) if o["value"] != NOVO]
    for i, o in enumerate(saida):
        o["position"] = i
    return saida


def reordenar_colunas():
    """A coluna nova nasce no fim do Kanban; coloca cada coluna na ordem das opções do status (só banco LOCAL)."""
    import subprocess
    _, f = campo("analiseJuridica", "status")
    ordem = {o["value"]: i for i, o in enumerate(sorted(f["options"], key=lambda o: o["position"]))}
    casos = " ".join(f"when '{v}' then {i}" for v, i in ordem.items())
    sql = f"""update core."viewGroup" vg set position = case vg."fieldValue" {casos} else {len(ordem)} end
      from core."view" v join core."objectMetadata" o on o.id = v."objectMetadataId"
      where vg."viewId" = v.id and o."nameSingular" = 'analiseJuridica' and v."mainGroupByFieldMetadataId" = '{f["id"]}' and vg."deletedAt" is null"""
    r = subprocess.run(["docker", "exec", "-i", "twenty_pg", "psql", "-U", "postgres", "-d", "default", "-At", "-v", "ON_ERROR_STOP=1"],
                       input=sql, capture_output=True, text=True, encoding="utf-8")
    print("colunas do Kanban reordenadas:", r.stdout.strip() or r.stderr.strip())
    subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    alvos = [("analiseJuridica", "status", "DIREITO_CREDITORIO", "Pré-análise finalizada", "purple"),
             ("negociacao", "decisaoJuridica", "AGUARDANDO", "Pré-análise finalizada", "purple")]

    # 1 e 2: opções
    for objeto, nome, depois, rotulo, cor in alvos:
        _, f = campo(objeto, nome)
        if modo == "desfazer":
            novas = sem_opcao(f["options"])
        else:
            novas = com_opcao(f["options"], depois, rotulo, cor)
        print(f"{objeto}.{nome}: " + ("já está como deve" if novas is None else f"{len(f['options'])} -> {len(novas)} opções"))
        if novas is None or modo == "plano":
            continue
        if modo == "aplicar" and f"{objeto}.{nome}" not in bkp:
            bkp[f"{objeto}.{nome}"] = {"options": f["options"], "quando": datetime.now().isoformat(timespec="seconds")}
            os.makedirs(os.path.dirname(BKP), exist_ok=True)
            json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        r = gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }", {"i": {"id": f["id"], "update": {"options": novas}}})
        print("   ", "ERRO " + str(r["errors"])[:400] if "errors" in r else "ok")

    if modo == "aplicar":
        reordenar_colunas()

    # 3: campo novo
    if modo != "desfazer":
        obj_id, f = campo("analiseJuridica", "desagioAplicado")
        print("analiseJuridica.desagioAplicado:", "já existe" if f else "será criado")
        if not f and modo == "aplicar":
            r = gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id name } }", {"i": {"field": {
                "objectMetadataId": obj_id, "type": "NUMBER", "name": "desagioAplicado", "label": "Deságio aplicado %",
                "description": "Deságio aplicado pela pré-análise, em % (o closer usa na proposta)", "icon": "IconPercentage"}}})
            print("   ", "ERRO " + str(r["errors"])[:500] if "errors" in r else "criado")

    # 4: regras de etapa
    existentes = http("GET", "/rest/regrasEtapa?limit=200")["data"]["regrasEtapa"]
    for stage, campos, nome in REGRAS:
        ja = next((x for x in existentes if x["objectNameSingular"] == "analiseJuridica" and x["stageValue"] == stage), None)
        if modo == "desfazer":
            if ja and ja["name"] == nome:
                http("DELETE", f"/rest/regrasEtapa/{ja['id']}")
                print(f"regra {stage}: removida")
            continue
        print(f"regra {stage}: " + ("já existe" if ja else "será criada") + f" ({', '.join(campos)})")
        if ja or modo == "plano":
            continue
        r = http("POST", "/rest/regrasEtapa", {"objectNameSingular": "analiseJuridica", "stageFieldName": "status", "stageValue": stage,
                                                "requiredFieldNames": campos, "name": nome})
        print("   ", "ERRO " + str(r["errors"])[:300] if "errors" in r else "criada")


if __name__ == "__main__":
    main()
