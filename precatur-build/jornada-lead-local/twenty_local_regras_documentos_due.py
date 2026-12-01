"""Regras de documentos da Due e da Análise definitiva — SOMENTE NO TWENTY LOCAL.

Uso:  python -I twenty_local_regras_documentos_due.py plano|aplicar|desfazer
  Due                -> só o documento pessoal (obrigação do comercial)
  Análise definitiva -> espelho fiscal (se certidão positiva) + processo do precatório
  Aprovado / Com ressalvas -> processo, documento pessoal, ofício, sentença/acórdão, cálculo
                              + certidão de casamento se o cedente for casado/união estável
Backup em backups_twenty/regras_documentos_antes.json. Recusa qualquer URL que não seja localhost.
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: este script só roda contra o Twenty local (localhost).")
BKP = os.path.join(AQUI, "backups_twenty", "regras_documentos_antes.json")
NOVO = {
    "DUE": ["documento:DOCUMENTO_PESSOAL"],
    "ANALISE_DEFINITIVA": ["documento:ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA", "documento:PROCESSO_PRECATORIO"],
}
APROVACAO = ["documento:PROCESSO_PRECATORIO", "documento:DOCUMENTO_PESSOAL", "documento:OFICIO_REQUISITORIO",
             "documento:SENTENCA_ACORDAO", "documento:CALCULO", "documento:CERTIDAO_CIVIL_SE_CASADO"]
NOVO["APROVADO"] = APROVACAO
NOVO["COM_RESSALVAS"] = APROVACAO


def api(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + "/rest/" + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        sys.exit(f"ERRO {e.code}: {e.read().decode()[:300]}")


def regras():
    r = api("GET", "regrasEtapa?limit=200")
    return {x["stageValue"]: x for x in next(iter(r["data"].values()))
            if x["objectNameSingular"] == "analiseJuridica" and x["stageValue"] in NOVO}


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    atuais = regras()
    if modo == "desfazer":
        antes = json.load(open(BKP, encoding="utf-8"))
        alvo = {k: v for k, v in antes.items()}
    else:
        alvo = NOVO
    for etapa, itens in alvo.items():
        regra = atuais.get(etapa)
        if regra is None:
            print(f"  {etapa}: regra não existe (nada a fazer)")
            continue
        print(f"  {etapa}: {regra['requiredFieldNames']} -> {itens}")
        if modo == "plano":
            continue
        if modo == "aplicar":
            antes = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
            antes.setdefault(etapa, regra["requiredFieldNames"])
            os.makedirs(os.path.dirname(BKP), exist_ok=True)
            json.dump(antes, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        api("PATCH", f"regrasEtapa/{regra['id']}", {"requiredFieldNames": itens})
        print("    ok")


if __name__ == "__main__":
    main()
