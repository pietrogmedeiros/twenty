"""Reclassifica anexos migrados do Bitrix: "Cálculo" e "Certidão" genéricos viram o tipo do campo de origem.

O plano (backups_twenty/reclassificacao_anexos_bitrix.json) foi montado cruzando o manifesto do backup do
Bitrix (negócio, campo, tamanho de cada arquivo) com os anexos do CRM (negociação.idBitrix -> precatório,
mesmo tamanho). Só tem ids de anexo e tipos. Exemplo de troca: CALCULO -> CALCULO_HOMOLOGADO quando o
arquivo veio do campo "Anexo - Cálculos Homologados".
Segurança: cada anexo só muda se AINDA estiver com o tipo genérico de origem (filtro id + tipo atual);
"desfazer" volta só os que ainda estão com o tipo novo. Rodar antes o twenty_local_tipos_documento.py.
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_reclassificar_anexos.py plano|aplicar|desfazer [caminho_do_plano.json]
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
LOTE = 200


def gql(q, v=None):
    # A API aceita ~100 chamadas por minuto: ritmo de 1 por 0,7 s e, se bater no limite, espera e repete
    for tentativa in range(5):
        time.sleep(0.7)
        rq = urllib.request.Request(URL + "/graphql", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                    headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
        try:
            r = json.load(urllib.request.urlopen(rq, timeout=180))
        except urllib.error.HTTPError as e:
            sys.exit("erro HTTP: " + e.read().decode()[:600])
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            print(f"  conexão falhou ({e}); tentando de novo em 15 s...", flush=True)
            time.sleep(15)
            continue
        if "errors" in r and "LIMIT_REACHED" in json.dumps(r["errors"]):
            print("  limite de chamadas: esperando 60 s...", flush=True)
            time.sleep(60)
            continue
        if "errors" in r:
            sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
        return r["data"]
    sys.exit("limite de chamadas persistente; rode de novo depois (o script retoma de onde parou)")


def contar(ids, tipo):
    total = 0
    for i in range(0, len(ids), LOTE):
        f = {"and": [{"id": {"in": ids[i:i + LOTE]}}, {"tipoDocumento": {"eq": tipo}}]}
        total += gql("query($f: AttachmentFilterInput){ attachments(filter:$f){ totalCount } }", {"f": f})["attachments"]["totalCount"]
    return total


def trocar(ids, de, para):
    feitos = 0
    for i in range(0, len(ids), LOTE):
        f = {"and": [{"id": {"in": ids[i:i + LOTE]}}, {"tipoDocumento": {"eq": de}}]}
        r = gql("mutation($f: AttachmentFilterInput!, $d: AttachmentUpdateInput!){ updateAttachments(filter:$f, data:$d){ id } }",
                {"f": f, "d": {"tipoDocumento": para}})
        feitos += len(r["updateAttachments"])
    return feitos


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    caminho = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, "backups_twenty", "reclassificacao_anexos_bitrix.json")
    plano = json.load(open(caminho, encoding="utf-8"))["trocas"]
    for chave, ids in plano.items():
        de, para = chave.split("->")
        if modo == "plano":
            print(f"{chave}: {len(ids)} no plano | ainda {de}: {contar(ids, de)} | já {para}: {contar(ids, para)}")
        elif modo == "aplicar":
            print(f"{chave}: {trocar(ids, de, para)} trocados de {len(ids)}")
        elif modo == "desfazer":
            print(f"{para}->{de}: {trocar(ids, para, de)} voltados de {len(ids)}")
        else:
            sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
