"""Teste de ponta a ponta do modo migração (só HML): cria negócios de teste em Jurídico com o modo
ligado e desligado e confere se a Análise Jurídica automática nasce ou não. Apaga tudo no fim.

Uso:  /usr/bin/python3 -I testar_modo_migracao.py --ambiente hml --sim
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import modo_migracao  # noqa: E402

URL, KEY, AMBIENTE = modo_migracao._config()
if AMBIENTE != "hml":
    sys.exit("RECUSADO: o teste cria e apaga registros; só roda no HML.")

ESPERA_CACHE = 13  # o servidor relê a chave a cada 10 s


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{metodo} {caminho}: HTTP {e.code} {e.read().decode()[:300]}")


def criar_negocio(nome):
    r = http("POST", "/rest/negociacoes", {"name": nome, "status": "JURIDICO_NO_PIPELINE"})
    return r["data"]["createNegociacao"]["id"]


def analises_do(negocio_id):
    filtro = urllib.request.quote(f"negociacaoId[eq]:{negocio_id}")
    return http("GET", f"/rest/analisesJuridicas?filter={filtro}")["data"]["analisesJuridicas"]


def negocio(negocio_id):
    return http("GET", f"/rest/negociacoes/{negocio_id}")["data"]["negociacao"]


def caso(nome, ligado):
    if ligado:
        modo_migracao.ligar(5)
    else:
        modo_migracao.desligar()
    time.sleep(ESPERA_CACHE)
    nid = criar_negocio(nome)
    time.sleep(8)  # os listeners rodam no worker, logo depois da gravação
    an = analises_do(nid)
    n = negocio(nid)
    return nid, an, n.get("entrouNaEtapaEm")


def main():
    criados, analises = [], []
    resultado = True
    try:
        nid, an, data = caso("TESTE modo migração LIGADO - pode apagar", True)
        criados.append(nid)
        analises += [a["id"] for a in an]
        ok = len(an) == 0 and not data
        resultado &= ok
        print(f"modo LIGADO:    análises criadas={len(an)} data de entrada={data!r} -> {'OK (nada disparou)' if ok else 'FALHOU'}")

        nid, an, data = caso("TESTE modo migração DESLIGADO - pode apagar", False)
        criados.append(nid)
        analises += [a["id"] for a in an]
        ok = len(an) == 1 and bool(data)
        resultado &= ok
        print(f"modo DESLIGADO: análises criadas={len(an)} data de entrada={'preenchida' if data else 'vazia'} -> {'OK (automações normais)' if ok else 'FALHOU'}")
    finally:
        modo_migracao.desligar()
        for aid in analises:
            http("DELETE", f"/rest/analisesJuridicas/{aid}")
        for nid in criados:
            http("DELETE", f"/rest/negociacoes/{nid}")
        print(f"limpeza: {len(criados)} negócios e {len(analises)} análises de teste apagados; modo desligado")
    sys.exit(0 if resultado else 1)


if __name__ == "__main__":
    main()
