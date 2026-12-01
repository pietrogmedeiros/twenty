"""Liga, renova, desliga ou mostra o modo migração do Twenty (configuracaoPrecatur, chave MODO_MIGRACAO).

Uso:  /usr/bin/python3 -I modo_migracao.py status --ambiente hml|prd
      /usr/bin/python3 -I modo_migracao.py ligar [minutos] --ambiente hml|prd --sim    (padrão: 30 min)
      /usr/bin/python3 -I modo_migracao.py desligar --ambiente hml|prd --sim
Com o modo ligado, as automações e travas Precatur deixam passar o que é gravado (ver
packages/twenty-server/src/modules/precatur-migration-mode). Vale até "ativoAte": o script de
migração renova a cada lote; se ele parar, o modo desliga sozinho quando o prazo vence.
O servidor lê a chave a cada 10 s, então ligar/desligar leva até 10 s para valer.
Também pode ser importado: from modo_migracao import ligar, desligar.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, "..", "jornada-lead-local"))

CHAVE = "MODO_MIGRACAO"
_cfg = None


def _config():
    global _cfg
    if _cfg is None:
        from _ambiente import carregar  # noqa: E402
        cfg, url, ambiente, _ = carregar()
        _cfg = (url, cfg["TWENTY_API_KEY"], ambiente)
    return _cfg


def _http(metodo, caminho, corpo=None):
    url, chave, _ = _config()
    rq = urllib.request.Request(url + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + chave, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode()[:300]}")


def _registros():
    filtro = urllib.request.quote(f'chave[eq]:"{CHAVE}"')
    r = _http("GET", f"/rest/configuracoesPrecatur?filter={filtro}&limit=50")
    return r.get("data", {}).get("configuracoesPrecatur", [])


def _gravar(ativo_ate):
    valor = {"ativoAte": ativo_ate}
    regs = _registros()
    if regs:
        for reg in regs:  # o servidor usa o mais recente; mantém todos iguais
            _http("PATCH", f"/rest/configuracoesPrecatur/{reg['id']}", {"valor": valor})
    else:
        _http("POST", "/rest/configuracoesPrecatur", {"name": "Modo migração", "chave": CHAVE, "valor": valor})


def ligar(minutos=30):
    ate = (datetime.now(timezone.utc) + timedelta(minutes=minutos)).isoformat(timespec="seconds").replace("+00:00", "Z")
    _gravar(ate)
    return ate


def desligar():
    _gravar(datetime(2000, 1, 1, tzinfo=timezone.utc).isoformat().replace("+00:00", "Z"))


def status():
    regs = _registros()
    if not regs:
        return "desligado (sem registro)"
    ate = (regs[0].get("valor") or {}).get("ativoAte")
    try:
        quando = datetime.fromisoformat(ate.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        return f"desligado (valor inválido: {ate!r})"
    agora = datetime.now(timezone.utc)
    if quando > agora:
        return f"LIGADO até {quando.astimezone().strftime('%d/%m %H:%M:%S')} (faltam {int((quando - agora).total_seconds() // 60)} min)"
    return "desligado"


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "status"
    if modo == "ligar":
        minutos = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 30
        print("modo migração ligado até", ligar(minutos))
    elif modo == "desligar":
        desligar()
        print("modo migração desligado")
    elif modo != "status":
        sys.exit(__doc__)
    print("status:", status())
