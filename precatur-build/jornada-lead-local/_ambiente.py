"""Escolha do ambiente (local, HML, PRD) para os scripts da jornada do lead.

Todos os scripts aceitam `--ambiente <nome>` em qualquer posição (padrão: local):
  local          -> .twenty.local.env   (precisa ser http://localhost)
  hml            -> .twenty.hml.env     (precisa ser *.twenty-hml.ti-preactur.space)
  hml-salvador   -> .twenty.hml-salvador.env
  prd            -> .twenty.prd.env     (precisa ser *crm.precatur.pro)
  prd-salvador   -> .twenty.prd-salvador.env

Fora do local, todo modo que grava (aplicar, desfazer, remover, um) exige também `--sim`;
sem ele o script recusa e só o `plano` roda. Os backups ficam em backups_twenty/<ambiente>/
(no local, continuam em backups_twenty/ como antes, para não perder os backups antigos).
"""
import os
import sys
from urllib.parse import urlparse

AQUI = os.path.dirname(os.path.abspath(__file__))
MODOS_LEITURA = {"plano", "status"}
HOSTS = {
    "hml": ".twenty-hml.ti-preactur.space",
    "prd": "crm.precatur.pro",
}


def _tirar_opcoes():
    """Remove --ambiente X e --sim de sys.argv (os scripts leem o resto por posição)."""
    ambiente, confirmado, resto = "local", False, [sys.argv[0]]
    args = sys.argv[1:]
    i = 0
    while i < len(args):
        if args[i] == "--ambiente" and i + 1 < len(args):
            ambiente = args[i + 1]
            i += 2
            continue
        if args[i].startswith("--ambiente="):
            ambiente = args[i].split("=", 1)[1]
        elif args[i] == "--sim":
            confirmado = True
        else:
            resto.append(args[i])
        i += 1
    sys.argv[:] = resto
    return ambiente, confirmado


def _ler_env(caminho):
    if not os.path.exists(caminho):
        sys.exit(f"Falta o arquivo {os.path.basename(caminho)} (TWENTY_URL e TWENTY_API_KEY), na pasta dos scripts.")
    cfg = {}
    for linha in open(caminho, encoding="utf-8"):
        linha = linha.strip()
        if "=" in linha and not linha.startswith("#"):
            k, v = linha.split("=", 1)
            cfg[k.strip()] = v.strip()
    for k in ("TWENTY_URL", "TWENTY_API_KEY"):
        if not cfg.get(k):
            sys.exit(f"{os.path.basename(caminho)}: falta {k}")
    return cfg


def carregar():
    """Devolve (cfg, URL, ambiente, pasta_backup). Recusa combinações perigosas."""
    ambiente, confirmado = _tirar_opcoes()
    cfg = _ler_env(os.path.join(AQUI, f".twenty.{ambiente}.env"))
    url = cfg["TWENTY_URL"].rstrip("/")
    host = urlparse(url).hostname or ""
    if ambiente == "local":
        if not url.startswith("http://localhost"):
            sys.exit("RECUSADO: o ambiente local precisa ser http://localhost.")
    else:
        base = ambiente.split("-")[0]
        if base not in HOSTS:
            sys.exit(f"RECUSADO: ambiente desconhecido '{ambiente}' (use local, hml, hml-salvador, prd, prd-salvador).")
        dominio = HOSTS[base].lstrip(".")
        if not url.startswith("https://") or not (host == dominio or host.endswith("." + dominio)):
            sys.exit(f"RECUSADO: {ambiente} aponta para {url}, que não é um endereço de {base.upper()}.")
        modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
        if modo not in MODOS_LEITURA and not confirmado:
            sys.exit(f"RECUSADO: '{modo}' grava em {ambiente.upper()} ({url}). Rode antes o 'plano' e repita com --sim.")
    cfg["TWENTY_URL"] = url
    pasta = os.path.join(AQUI, "backups_twenty") if ambiente == "local" else os.path.join(AQUI, "backups_twenty", ambiente)
    os.makedirs(pasta, exist_ok=True)
    print(f"[ambiente: {ambiente} -> {url}]")
    return cfg, url, ambiente, pasta
