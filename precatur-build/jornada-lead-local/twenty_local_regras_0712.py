"""Regras de etapa alteradas em 07/12 (Victor):

1. Negociação → Jurídico: deixa de exigir o Nº do precatório. Crédito sem número segue para o Jurídico e
   vira Direito creditório (a trava de entrada em Direito creditório já confere que o número está vazio).
2. Análise → Due: além do Documento pessoal, exige o Processo do precatório. ATENÇÃO: a trava do Aceite
   (negociação) usa os documentos desta regra, então marcar o aceite também passa a exigir o processo.
(A regra da Pré-análise finalizada sem deságio fica no twenty_local_analise_ajustes_0712.py.)
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_regras_0712.py plano|aplicar|desfazer
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

# (objeto, etapa, tirar, acrescentar): parte da lista ATUAL do ambiente, sem perder o que só ele tiver
MUDANCAS = [
    ("negociacao", "JURIDICO_NO_PIPELINE", ["numeroPrecatorio"], []),
    ("analiseJuridica", "DUE", [], ["documento:DOCUMENTO_PESSOAL", "documento:PROCESSO_PRECATORIO"]),
]
BKP_PREFIXO = "regras_0712_antes_"


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        sys.exit(f"erro HTTP {metodo} {caminho}: " + e.read().decode()[:500])


def regra(regras, objeto, etapa):
    achadas = [r for r in regras if r.get("objectNameSingular") == objeto
               and r.get("stageFieldName") == "status" and r.get("stageValue") == etapa]
    if len(achadas) != 1:
        sys.exit(f"esperava 1 regra {objeto}/{etapa}, achei {len(achadas)}")
    return achadas[0]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    regras = http("GET", "/rest/regrasEtapa?limit=200")["data"]["regrasEtapa"]
    atuais = []
    for o, e, tirar, por in MUDANCAS:
        r = regra(regras, o, e)
        novos = [c for c in r["requiredFieldNames"] if c not in tirar]
        novos += [c for c in por if c not in novos]
        atuais.append((r, novos))
    for r, novos in atuais:
        print(f"{r['objectNameSingular']}/{r['stageValue']}: {r['requiredFieldNames']} -> {novos}")
    if modo == "plano":
        return
    if modo == "aplicar":
        arq = os.path.join(PASTA_BACKUP, f"{BKP_PREFIXO}{datetime.now():%Y%m%d_%H%M%S}.json")
        json.dump([{k: r[k] for k in ("id", "objectNameSingular", "stageValue", "requiredFieldNames")} for r, _ in atuais],
                  open(arq, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("backup:", arq)
        for r, novos in atuais:
            if r["requiredFieldNames"] != novos:
                http("PATCH", f"/rest/regrasEtapa/{r['id']}", {"requiredFieldNames": novos})
                print("atualizada:", r["objectNameSingular"], r["stageValue"])
    elif modo == "desfazer":
        fs = sorted(x for x in os.listdir(PASTA_BACKUP) if x.startswith(BKP_PREFIXO))
        if not fs:
            sys.exit("sem backup; nada a desfazer")
        for r in json.load(open(os.path.join(PASTA_BACKUP, fs[0]), encoding="utf-8")):
            http("PATCH", f"/rest/regrasEtapa/{r['id']}", {"requiredFieldNames": r["requiredFieldNames"]})
            print("voltou:", r["objectNameSingular"], r["stageValue"], r["requiredFieldNames"])
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
