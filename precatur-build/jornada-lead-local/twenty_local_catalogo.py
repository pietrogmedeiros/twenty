"""Catálogo de traduções da aplicação "Custom" (Precatur) — SOMENTE NO TWENTY LOCAL por enquanto.

O servidor do Twenty traduz rótulos pelo idioma do usuário (cabeçalho x-locale). Para entidades da
aplicação "Custom" ele só traduz se existir um catálogo em core."applicationTranslation".
Este script monta esse catálogo (código da frase -> tradução) a partir dos rótulos em inglês que
existem nas entidades Custom e das traduções do próprio servidor, com nossos ajustes (OVERRIDES).

Uso:
  python -I twenty_local_catalogo.py plano     # lista o que seria traduzido
  python -I twenty_local_catalogo.py aplicar   # grava o catálogo (pt-BR e pt-PT) e limpa o cache
  python -I twenty_local_catalogo.py remover   # apaga o catálogo (volta ao estado atual)
Recusa rodar se a chave não for do localhost.
"""
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(AQUI, ".twenty.local.env"), encoding="utf-8") if "=" in l)
URL = cfg["TWENTY_URL"].rstrip("/")
if not URL.startswith("http://localhost"):
    sys.exit("RECUSADO: só roda contra o Twenty local (localhost).")

REGISTRATION_ID = "2f1430a7-84aa-4bfb-af86-855e6471cadf"  # aplicação Custom do workspace Precatur
APP_ID_PREFIX = "4b5ec29c"
PO = os.path.join(AQUI, "..", "..", "packages", "twenty-server", "src", "engine", "core-modules", "i18n", "locales", "pt-BR.po")
LOCALES = ["pt-BR", "pt-PT"]

# Nossas preferências (têm prioridade sobre o catálogo do servidor)
OVERRIDES = {
    "Timeline": "Histórico",
    "Creation date": "Data de criação",
    "Last update": "Última atualização",
    "Timeline Activities": "Atividades da linha do tempo",
    "Relations": "Vínculos",
}


def message_id(msg, context=""):
    h = hashlib.sha256((msg + "\x1f" + (context or "")).encode("utf-8")).digest()
    return base64.b64encode(h).decode()[:6]


def ler_po():
    txt = open(PO, encoding="utf-8").read()
    out = {}
    for m in re.finditer(r'msgid "((?:[^"\\]|\\.)*)"\nmsgstr "((?:[^"\\]|\\.)*)"', txt):
        if m.group(1) and m.group(2) and m.group(1) != m.group(2):
            out[m.group(1)] = m.group(2)
    return out


def sql(q):
    r = subprocess.run(["docker", "exec", "-i", "twenty_pg", "psql", "-U", "postgres", "-d", "default", "-At", "-F", "|"],
                       input=q, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


def gql(q):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(rq, timeout=60))


def coletar():
    """Rótulos em inglês das entidades Custom: campos, objetos, abas e widgets."""
    textos = set()
    r = gql('{ objects(paging:{first:200}) { edges { node { labelSingular labelPlural applicationId fields(paging:{first:500}) { edges { node { label applicationId } } } } } } }')
    for e in r["data"]["objects"]["edges"]:
        o = e["node"]
        if (o["applicationId"] or "").startswith(APP_ID_PREFIX):
            textos.update([o["labelSingular"], o["labelPlural"]])
        for f in o["fields"]["edges"]:
            if (f["node"]["applicationId"] or "").startswith(APP_ID_PREFIX):
                textos.add(f["node"]["label"])
    for t in sql('select distinct title from core."pageLayoutTab" where "applicationId"::text like \'' + APP_ID_PREFIX + '%\'').splitlines():
        textos.add(t)
    for t in sql('select distinct title from core."pageLayoutWidget" where "applicationId"::text like \'' + APP_ID_PREFIX + '%\'').splitlines():
        textos.add(t)
    return {t for t in textos if t}


def montar():
    po = ler_po()
    textos = coletar()
    msgs, sem = {}, []
    for t in sorted(textos):
        trad = OVERRIDES.get(t) or po.get(t)
        if trad and trad != t:
            msgs[message_id(t)] = trad
            print(f"  {t!r:42} -> {trad!r}")
        else:
            sem.append(t)
    return msgs, sem


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo == "remover":
        sql(f"delete from core.\"applicationTranslation\" where \"applicationRegistrationId\" = '{REGISTRATION_ID}'")
        subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)
        print("catálogo removido e cache limpo"); return
    print("traduções que o catálogo teria:")
    msgs, sem = montar()
    print(f"\n{len(msgs)} frases traduzidas; {len(sem)} textos sem tradução no catálogo (ficam como estão):")
    print("  ", [s for s in sem if re.search(r"[A-Za-z]", s)][:60])
    if modo != "aplicar":
        return
    payload = json.dumps(msgs, ensure_ascii=False).replace("'", "''")
    for loc in LOCALES:
        sql(f"delete from core.\"applicationTranslation\" where \"applicationRegistrationId\" = '{REGISTRATION_ID}' and locale = '{loc}'")
        sql(f"insert into core.\"applicationTranslation\" (id, \"applicationRegistrationId\", locale, messages) values (gen_random_uuid(), '{REGISTRATION_ID}', '{loc}', '{payload}'::jsonb)")
    subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)
    print("\ncatálogo gravado para", LOCALES, "e cache limpo")


if __name__ == "__main__":
    main()
