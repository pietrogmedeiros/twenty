"""Catálogo de traduções da aplicação "Custom" (Precatur). Ambiente: --ambiente local|hml|prd (ver _ambiente.py).

O servidor do Twenty traduz rótulos pelo idioma do usuário (cabeçalho x-locale). Para entidades da
aplicação "Custom" ele só traduz se existir um catálogo em core."applicationTranslation".
Este script monta esse catálogo (código da frase -> tradução) a partir dos rótulos em inglês que
existem nas entidades Custom e das traduções do próprio servidor, com nossos ajustes (OVERRIDES).

Uso:
  python -I twenty_local_catalogo.py plano     # lista o que seria traduzido
  python -I twenty_local_catalogo.py aplicar   # grava o catálogo (pt-BR e pt-PT) e limpa o cache
  python -I twenty_local_catalogo.py remover   # apaga o catálogo (volta ao estado atual)
Fora do local só gera o .sql (não executa).
"""
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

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
    """Só no ambiente local (container twenty_pg). Fora dele o script gera um arquivo .sql."""
    r = subprocess.run(["docker", "exec", "-i", "twenty_pg", "psql", "-U", "postgres", "-d", "default", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1"],
                       input=q, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


def gql(q):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    r = json.load(urllib.request.urlopen(rq, timeout=60))
    if r.get("errors"):
        sys.exit("ERRO: " + json.dumps(r["errors"], ensure_ascii=False)[:500])
    return r


def app_custom(objetos):
    """Id da aplicação Custom do workspace = a aplicação dona do objeto negociacao (criado por nós)."""
    neg = next((o for o in objetos if o["nameSingular"] == "negociacao"), None)
    if not neg or not neg["applicationId"]:
        sys.exit("não achei a aplicação Custom (objeto negociacao sem applicationId)")
    return neg["applicationId"]


def coletar():
    """Rótulos em inglês das entidades Custom: campos, objetos, abas e widgets (tudo pela API)."""
    textos = set()
    r = gql('{ objects(paging:{first:200}) { edges { node { nameSingular labelSingular labelPlural applicationId '
            'fields(paging:{first:500}) { edges { node { label applicationId } } } } } } }')
    objetos = [e["node"] for e in r["data"]["objects"]["edges"]]
    app = app_custom(objetos)
    for o in objetos:
        if o["applicationId"] == app:
            textos.update([o["labelSingular"], o["labelPlural"]])
        for f in o["fields"]["edges"]:
            if f["node"]["applicationId"] == app:
                textos.add(f["node"]["label"])
    r = gql('{ getPageLayouts { tabs { title applicationId widgets { title applicationId } } } }')
    for lay in r["data"]["getPageLayouts"]:
        for t in lay["tabs"]:
            if t["applicationId"] == app:
                textos.add(t["title"])
            for w in t["widgets"]:
                if w["applicationId"] == app:
                    textos.add(w["title"])
    return {t for t in textos if t}, app


def montar():
    po = ler_po()
    textos, app = coletar()
    msgs, sem = {}, []
    for t in sorted(textos):
        trad = OVERRIDES.get(t) or po.get(t)
        if trad and trad != t:
            msgs[message_id(t)] = trad
            print(f"  {t!r:42} -> {trad!r}")
        else:
            sem.append(t)
    return msgs, sem, app


def bloco_sql(app, msgs, remover=False):
    """SQL que acha o registro da aplicação Custom pelo id dela e grava/apaga o catálogo.
    Ao gravar, recusa se já houver catálogo (para trocar: rode o remover antes)."""
    cab = f"""do $$
declare reg uuid; n int;
begin
  select "applicationRegistrationId" into reg from core.application where id = '{app}';
  if reg is null then raise exception 'aplicação Custom {app} sem applicationRegistrationId: o catálogo não teria efeito'; end if;
"""
    if remover:
        return cab + """  delete from core."applicationTranslation" where "applicationRegistrationId" = reg;
  get diagnostics n = row_count; raise notice 'linhas apagadas: %', n;
end $$;
"""
    payload = json.dumps(msgs, ensure_ascii=False).replace("'", "''")
    corpo = """  select count(*) into n from core."applicationTranslation" where "applicationRegistrationId" = reg and "deletedAt" is null;
  if n > 0 then raise exception 'já existe catálogo (% linhas); rode o remover antes', n; end if;
"""
    for loc in LOCALES:
        corpo += f"""  insert into core."applicationTranslation" (id, "applicationRegistrationId", locale, messages)
    values (gen_random_uuid(), reg, '{loc}', '{payload}'::jsonb);
"""
    return cab + corpo + "  raise notice 'catálogo gravado';\nend $$;\n"


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    print("traduções que o catálogo teria:")
    msgs, sem, app = montar()
    print(f"\n{len(msgs)} frases traduzidas; {len(sem)} textos sem tradução no catálogo (ficam como estão):")
    print("  ", [s for s in sem if re.search(r"[A-Za-z]", s)][:60])
    print("aplicação Custom:", app)
    if modo not in ("aplicar", "remover"):
        return
    q = bloco_sql(app, msgs, remover=(modo == "remover"))
    if AMBIENTE == "local":
        if modo == "aplicar":
            sql(bloco_sql(app, {}, remover=True))
        print(sql(q) or "ok")
        subprocess.run(["docker", "exec", "twenty_redis", "redis-cli", "FLUSHALL"], capture_output=True)
        print("catálogo", "gravado" if modo == "aplicar" else "removido", "no local e cache limpo")
        return
    arq = os.path.join(PASTA_BACKUP, f"catalogo_{modo}_{datetime.now():%Y%m%d_%H%M%S}.sql")
    open(arq, "w", encoding="utf-8").write(f"-- {AMBIENTE}: catálogo da aplicação Custom ({modo}). Colar no console do banco.\n" + q)
    print(f"\nSQL gerado (não foi executado): {arq}")
    print("Cole no console do Postgres do ambiente. O servidor relê o catálogo sozinho em até 30 s (não precisa limpar o Redis).")


if __name__ == "__main__":
    main()
