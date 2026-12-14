"""Honorários contratuais (R$) da Análise jurídica passa a ser EDITÁVEL na tela.

Antes o campo só vinha da calculadora (pré-análise). Mas há contas feitas fora dela (planilha, perito),
e aí ninguém conseguia preencher o valor. Agora o advogado digita; a calculadora continua gravando
pela chave de API. Workflows automáticos e agentes de IA seguem barrados pelo módulo
precatur-honorarios (workflow rodado à mão e o chat de IA agem como a pessoa e gravam).

ORDEM: rodar SÓ DEPOIS do deploy do código que libera pessoas no módulo precatur-honorarios.
Sem ele o servidor ignora "editável na tela": o script para com FALHOU sem mudar nada.
Para reverter o código, rodar o `desfazer` ANTES (o código antigo também ignora a volta).

O que muda no campo honorariosContratuaisValor: isUIEditable false -> true e a descrição.
Nada muda nos valores gravados.

Ambiente: --ambiente local|hml|prd (ver _ambiente.py); fora do local, gravar exige --sim.
Uso:  python -I twenty_local_honorarios_editavel.py plano|aplicar|desfazer
  desfazer = volta a "não editável" com a descrição anterior (guardada no backup do aplicar).
"""
import datetime
import glob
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

CAMPO = "honorariosContratuaisValor"
DESCRICAO = ("Vem da calculadora (pré-análise): % de honorários contratuais × valor bruto atualizado. "
             "Se a conta foi feita fora da calculadora, digite aqui.")
PREFIXO_BACKUP = "honorarios_editavel_antes_"


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=120))
    except urllib.error.HTTPError as e:
        r = {"errors": [e.read().decode()[:600]]}
    if "errors" in r:
        sys.exit("erro: " + json.dumps(r["errors"], ensure_ascii=False)[:600])
    return r["data"]


def campo_atual():
    d = gql('{ objects(paging:{first:200}) { edges { node { nameSingular fields(paging:{first:500}) '
            '{ edges { node { id name label description isActive isUIEditable } } } } } } }')
    obj = next((e["node"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "analiseJuridica"), None)
    if obj is None:
        sys.exit("objeto analiseJuridica não existe neste ambiente")
    campo = next((e["node"] for e in obj["fields"]["edges"] if e["node"]["name"] == CAMPO), None)
    if campo is None:
        sys.exit(f"campo {CAMPO} não existe neste ambiente (criar antes com twenty_local_honorarios.py)")
    return campo


def atualizar(campo_id, dados):
    return gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i)"
               "{ id name isUIEditable description } }",
               {"i": {"id": campo_id, "update": dados}})["updateOneField"]


def backup_original():
    """O backup do estado ANTES do 1º aplicar (só existe um ativo; o desfazer o marca como usado)."""
    arquivos = sorted(a for a in glob.glob(os.path.join(PASTA_BACKUP, PREFIXO_BACKUP + "*.json"))
                      if not a.endswith(".usado.json"))
    return arquivos[0] if arquivos else None


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    c = campo_atual()
    print(f"{CAMPO}: editável na tela = {c['isUIEditable']}, ativo = {c['isActive']}")
    print(f"  descrição atual: {c['description']!r}")
    if modo == "plano":
        if c["isUIEditable"] and c["description"] == DESCRICAO:
            print("nada a fazer: já está editável com a descrição nova")
        else:
            print(f"aplicar: editável na tela -> True; descrição -> {DESCRICAO!r}")
        return
    if modo == "aplicar":
        if c["isUIEditable"] and c["description"] == DESCRICAO:
            print("nada a fazer: já está editável com a descrição nova")
            return
        caminho = backup_original()
        if caminho and json.load(open(caminho, encoding="utf-8"))["id"] != c["id"]:
            # campo apagado e recriado depois do backup: o backup antigo não serve para o desfazer
            os.replace(caminho, caminho[:-len(".json")] + ".outro_campo.usado.json")
            print("backup de outro campo (recriado) posto de lado:", os.path.basename(caminho))
            caminho = None
        if caminho:
            print("backup do estado original já existe (mantido):", caminho)
        else:
            carimbo = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
            caminho = os.path.join(PASTA_BACKUP, f"{PREFIXO_BACKUP}{carimbo}.json")
            with open(caminho, "w", encoding="utf-8") as f:
                json.dump(c, f, ensure_ascii=False, indent=2)
            print("backup:", caminho)
        # primeiro só o "editável na tela": sem o código desta branch o servidor o ignora (e aplicaria a
        # descrição "digite aqui" num campo travado); a descrição só muda depois de confirmado
        r = atualizar(c["id"], {"isUIEditable": True})
        if not r["isUIEditable"]:
            sys.exit("FALHOU: o servidor ignorou 'editável na tela' (falta o código desta branch no ar?); "
                     "nada mudou")
        r = atualizar(c["id"], {"description": DESCRICAO})
        print("aplicado:", r)
    elif modo == "desfazer":
        caminho = backup_original()
        if not caminho:
            sys.exit(f"sem backup {PREFIXO_BACKUP}*.json em {PASTA_BACKUP}: nada a desfazer")
        antes = json.load(open(caminho, encoding="utf-8"))
        if antes["id"] != c["id"]:
            sys.exit(f"o backup {os.path.basename(caminho)} é de outro campo (id {antes['id']}): recusado")
        print("backup:", caminho)
        r = atualizar(c["id"], {"isUIEditable": antes["isUIEditable"]})
        if r["isUIEditable"] != antes["isUIEditable"]:
            sys.exit("FALHOU: o servidor ignorou 'editável na tela' (código desta branch já revertido?); "
                     "nada mudou, backup mantido")
        r = atualizar(c["id"], {"description": antes["description"]})
        print("desfeito:", r)
        os.replace(caminho, caminho[:-len(".json")] + ".usado.json")
    else:
        sys.exit("modo desconhecido: use plano, aplicar ou desfazer")


if __name__ == "__main__":
    main()
