"""Anexos do "Anexo - Processo" do Bitrix: "Processo de precatório" -> "Processo" (09/12/2026).

A migração mandou o campo "Anexo - Processo" (autos do processo, base da pré-análise) para
PROCESSO_PRECATORIO pela regra genérica "processo|precatorio" do de_para_arquivos.py (já corrigida).
O plano lista os anexos a corrigir. Ele foi montado pelo Victor cruzando os anexos do PRD com o
manifesto do backup do Bitrix (negócio + campo + nome do arquivo). Fica fora do git (repositório
público): pedir o arquivo ao Victor e passar o caminho como 2º argumento.

Só troca o anexo que AINDA está como PROCESSO_PRECATORIO (o que alguém já reclassificou à mão fica).
Rodar DEPOIS do deploy da tela (bloco Jurídico · Pré-análise com "Processo"); antes dele o "Processo"
aparece em "Outros".

Atenção (regras de etapa): Due, Análise definitiva, Aprovado e a trava do Aceite exigem "Processo de
precatório". Em 09/12, 109 casos em andamento ficavam sem ele depois da correção (100 em Pré-análise
finalizada, 3 na Due, 6 na Análise definitiva): avisar o time antes.

Uso:  python -I twenty_local_reclassificar_processo.py plano|aplicar|desfazer <plano.json>
Fora do local, gravar exige --sim (ver _ambiente.py). O "desfazer" usa o backup gravado pelo "aplicar".
"""
import glob
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

DE, PARA = "PROCESSO_PRECATORIO", "PROCESSO"
BKP_PREFIXO = "reclassificar_processo_antes_"


def gql(q, v=None, caminho="/graphql"):
    for tentativa in range(5):
        rq = urllib.request.Request(URL + caminho, data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                    headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
        try:
            r = json.load(urllib.request.urlopen(rq, timeout=120))
        except urllib.error.HTTPError as e:
            if e.code == 429 and tentativa < 4:
                time.sleep(15)
                continue
            sys.exit(f"erro HTTP {e.code}: " + e.read().decode()[:400])
        if r.get("errors"):
            sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:400])
        return r["data"]


def tipo_existe():
    d = gql('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:300}) { edges { node { name options } } } } } } }',
            caminho="/metadata")
    campo = next(f["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "attachment"
                 for f in e["node"]["fields"]["edges"] if f["node"]["name"] == "tipoDocumento")
    return any(o["value"] == PARA for o in campo["options"])


def atuais(ids):
    out = {}
    for i in range(0, len(ids), 100):
        d = gql("query($f: AttachmentFilterInput){ attachments(first: 100, filter: $f) { edges { node { id tipoDocumento } } } }",
                {"f": {"id": {"in": ids[i:i + 100]}}})
        out.update({e["node"]["id"]: e["node"]["tipoDocumento"] for e in d["attachments"]["edges"]})
    return out


def grava(lista, tipo):
    for n, i in enumerate(lista, 1):
        gql("mutation($i: UUID!, $d: AttachmentUpdateInput!){ updateAttachment(id: $i, data: $d) { id } }",
            {"i": i, "d": {"tipoDocumento": tipo}})
        if n % 100 == 0:
            print(f"  {n}/{len(lista)}")
        time.sleep(0.65)  # limite de ~100 chamadas/min da API


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo == "desfazer":
        fs = sorted(glob.glob(os.path.join(PASTA_BACKUP, BKP_PREFIXO + "*.json")))
        if not fs:
            sys.exit("sem backup do aplicar; nada a desfazer")
        ids = json.load(open(fs[-1], encoding="utf-8"))["trocados"]
        agora = atuais(ids)
        voltar = [i for i in ids if agora.get(i) == PARA]
        print(f"desfazer {os.path.basename(fs[-1])}: {len(voltar)} de {len(ids)} voltam para {DE}")
        grava(voltar, DE)
        return
    if len(sys.argv) < 3:
        sys.exit("passe o plano: twenty_local_reclassificar_processo.py plano|aplicar <plano.json>")
    plano = json.load(open(sys.argv[2], encoding="utf-8"))
    ids = [a["attachmentId"] for a in (plano["anexos"] if isinstance(plano, dict) else plano)]
    if not tipo_existe():
        sys.exit(f"o tipo {PARA} não existe no tipoDocumento deste ambiente (rodar criar-pasta-documentos.mjs ou criar a opção)")
    agora = atuais(ids)
    c = Counter("sumiu" if i not in agora else agora[i] for i in ids)
    trocar = [i for i in ids if agora.get(i) == DE]
    print(f"plano: {len(ids)} anexos | ainda {DE}: {c[DE]} | já {PARA}: {c[PARA]} | outro tipo: "
          f"{sum(v for k, v in c.items() if k not in (DE, PARA, 'sumiu'))} | não existem: {c['sumiu']}")
    if modo != "aplicar":
        return
    arq = os.path.join(PASTA_BACKUP, f"{BKP_PREFIXO}{datetime.now():%Y%m%d_%H%M%S}.json")
    json.dump({"quando": datetime.now().isoformat(timespec="seconds"), "trocados": trocar}, open(arq, "w", encoding="utf-8"))
    print("backup:", os.path.basename(arq))
    grava(trocar, PARA)
    print(f"{len(trocar)} anexos agora são {PARA}")


if __name__ == "__main__":
    main()
