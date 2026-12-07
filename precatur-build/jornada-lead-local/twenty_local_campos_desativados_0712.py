"""Campos sem uso desativados em 07/12 (somem da tela; o dado, se houver, fica guardado e o campo pode voltar).

  negociacao.resposta  '3. "Resposta"'  — sobra de um formulário numerado do Bitrix; lá era sim/não e ficou
                                          "não" nos 4.619 negócios; aqui é texto vazio em todas as negociações.
(O "Valor líquido estimado" da análise é desativado no twenty_local_analise_ajustes_0712.py.)
Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_campos_desativados_0712.py plano|aplicar|desfazer
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()

CAMPOS = [("negociacao", "resposta")]


def meta(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        r = {"errors": [e.read().decode()[:500]]}
    if "errors" in r:
        sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:500])
    return r["data"]


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    objs = meta('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:500}) '
                '{ edges { node { id name label isActive } } } } } } }')["objects"]["edges"]
    por_obj = {e["node"]["nameSingular"]: {f["node"]["name"]: f["node"] for f in e["node"]["fields"]["edges"]} for e in objs}
    for obj, nome in CAMPOS:
        f = por_obj.get(obj, {}).get(nome)
        if f is None:
            print(f"{obj}.{nome}: não existe neste ambiente")
            continue
        print(f"{obj}.{nome} ({f['label']}): ativo = {f['isActive']}")
        alvo = {"aplicar": False, "desfazer": True}.get(modo)
        if modo not in ("plano", "aplicar", "desfazer"):
            sys.exit("modo desconhecido: use plano, aplicar ou desfazer")
        if alvo is not None and f["isActive"] != alvo:
            r = meta("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id name isActive } }",
                     {"i": {"id": f["id"], "update": {"isActive": alvo}}})
            print("  ->", r["updateOneField"])


if __name__ == "__main__":
    main()
