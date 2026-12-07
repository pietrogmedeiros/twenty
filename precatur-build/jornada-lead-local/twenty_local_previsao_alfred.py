"""Corrige a "Previsão Alfred" (analiseJuridica.previsaoPagamentoAno) gravada pela migração do Bitrix.

Regra (Victor, 07/12): o campo recebe SÓ o ano do campo "Previsão de pagamento" do Alfred no Bitrix
(UF_CRM_PREVISAO_PGTO_ALFRED). Vazio ou sem ano ("Edital de acordo", "-") = vazio. A migração usava o
"Ano pagador pelo ente" (UF_CRM_1769029631690) quando o Alfred estava vazio — esse é o ano da fila que o
ente está pagando, não uma previsão. O migrar.py já foi corrigido; este script limpa o que foi gravado.

Plano: backups_twenty/correcao_previsao_alfred.json (backup do Bitrix de 01/12 × cópia do PRD de 07/12).
Só entram análises cujo valor atual é comprovadamente o "ano pagador"; as que não batem com o backup
(Alfred preenchido depois de 01/12?) ficam em "duvidas_nao_mexer" e não são tocadas.
Segurança: cada análise só muda se AINDA tiver o valor registrado no plano ("atual"). O "desfazer" volta
o ano antigo das análises do plano filtrando só pelo id (sobrescreve um ano digitado depois da correção).
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_previsao_alfred.py plano|aplicar|desfazer [caminho_do_plano.json]
"""
import collections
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
CAMPO = "previsaoPagamentoAno"


def gql(q, v=None):
    # A API aceita ~100 chamadas por minuto: ritmo de 1 por 0,7 s e, se bater no limite, espera e repete
    for _ in range(5):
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


def grupos(trocas, de_chave, para_chave):
    """{(valor_de, valor_para): [ids]} para gravar em lote com filtro pelo valor atual."""
    g = collections.defaultdict(list)
    for t in trocas:
        g[(t[de_chave], t[para_chave])].append(t["id"])
    return g


def filtro(ids, valor):
    cond = {CAMPO: {"is": "NULL"}} if valor is None else {CAMPO: {"eq": valor}}
    return {"and": [{"id": {"in": ids}}, cond]}


def contar(ids, valor):
    total = 0
    for i in range(0, len(ids), LOTE):
        total += gql("query($f: AnaliseJuridicaFilterInput){ analisesJuridicas(filter:$f){ totalCount } }",
                     {"f": filtro(ids[i:i + LOTE], valor)})["analisesJuridicas"]["totalCount"]
    return total


def gravar(ids, de, para):
    feitos = 0
    for i in range(0, len(ids), LOTE):
        # Voltar de vazio (de=None) filtra só por id: "is NULL" em updateMany dá "Data validation error"
        f = {"id": {"in": ids[i:i + LOTE]}} if de is None else filtro(ids[i:i + LOTE], de)
        r = gql("mutation($f: AnaliseJuridicaFilterInput!, $d: AnaliseJuridicaUpdateInput!)"
                "{ updateAnalisesJuridicas(filter:$f, data:$d){ id } }",
                {"f": f, "d": {CAMPO: para}})
        feitos += len(r["updateAnalisesJuridicas"])
    return feitos


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    caminho = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, "backups_twenty", "correcao_previsao_alfred.json")
    dados = json.load(open(caminho, encoding="utf-8"))
    trocas = dados["trocas"]
    print(f"plano: {len(trocas)} análises a corrigir; {len(dados.get('duvidas_nao_mexer', []))} em dúvida (não mexe)")
    if modo == "plano":
        ainda = sum(contar(ids, de) for (de, _), ids in grupos(trocas, "atual", "correto").items())
        print(f"ainda com o valor antigo neste ambiente: {ainda}")
    elif modo == "aplicar":
        total = sum(gravar(ids, de, para) for (de, para), ids in grupos(trocas, "atual", "correto").items())
        print(f"corrigidas: {total}")
    elif modo == "desfazer":
        total = sum(gravar(ids, de, para) for (de, para), ids in grupos(trocas, "correto", "atual").items())
        print(f"voltadas ao valor antigo: {total}")
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
