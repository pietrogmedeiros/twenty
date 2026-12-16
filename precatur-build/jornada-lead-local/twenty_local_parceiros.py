"""Parceiros (dez/2026): negócios que chegam pelo App Precatur, enviados por um parceiro.

O parceiro cadastra o precatório no app (nome, CPF, nº do processo, telefone e valor do ofício). O app cria a
Negociação já em "Jurídico" (o servidor espelha na Análise Jurídica em "Pré Análise Automática"), marcada com a
tag "Parceiros" e com o nome do parceiro. O andamento volta para o app pelo webhook.

O que faz (modo aplicar), idempotente:
  1. negociacao.parceiros e analiseJuridica.parceiros: tag "Parceiros" (lista múltipla com uma opção, roxa),
     no mesmo formato de "Recuperado" e "Pendência comercial". O app grava; pessoas não precisam mexer.
  2. negociacao.parceiroNome: texto "Parceiro", com o nome de quem enviou (o app grava).
  3. A tag aparece no card de todos os Kanbans dos dois objetos e no painel do negócio, ao lado de "Recuperado".
  4. Modo "webhook <url> <segredo>": cadastra o webhook que avisa o app (negócio, análise e anexos).
     O mesmo segredo vai na variável TWENTY_WEBHOOK_SECRET do backend do app.

Uso:
  python -I twenty_local_parceiros.py plano|aplicar|desfazer --ambiente local|hml|prd [--sim]
  python -I twenty_local_parceiros.py webhook https://app.../api/parceiros/webhook/twenty <segredo> --ambiente prd --sim
O desfazer só remove campo que nenhum registro esteja usando (e tira o webhook do app, se houver).
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
KEY = cfg["TWENTY_API_KEY"]

TAG = {"label": "Parceiros", "value": "PARCEIROS", "color": "purple", "position": 0}
CAMPOS = [
    {"objeto": "negociacao", "plural": "negociacoes", "name": "parceiros", "type": "MULTI_SELECT", "label": "Parceiros",
     "icon": "IconAffiliate", "options": [TAG], "filtro_uso": 'parceiros[containsAny]:["PARCEIROS"]',
     "description": "Negócio enviado por um parceiro pelo App Precatur (o app grava)."},
    {"objeto": "analiseJuridica", "plural": "analisesJuridicas", "name": "parceiros", "type": "MULTI_SELECT",
     "label": "Parceiros", "icon": "IconAffiliate", "options": [TAG], "filtro_uso": 'parceiros[containsAny]:["PARCEIROS"]',
     "description": "Análise de negócio enviado por um parceiro pelo App Precatur (o app grava)."},
    {"objeto": "negociacao", "plural": "negociacoes", "name": "parceiroNome", "type": "TEXT", "label": "Parceiro",
     "icon": "IconAffiliate", "filtro_uso": "parceiroNome[is]:NOT_NULL",
     "description": "Nome do parceiro que enviou o negócio pelo App Precatur (o app grava)."},
]
# Campo ao lado do qual a tag entra no painel do negócio
VIZINHO_NO_PAINEL = "recuperado"
OPERACOES_WEBHOOK = ["negociacao.updated", "analiseJuridica.created", "analiseJuridica.updated",
                     "attachment.created", "attachment.updated"]
DESCRICAO_WEBHOOK = "App Precatur: andamento dos negócios de parceiros"


def http(metodo, caminho, corpo=None):
    rq = urllib.request.Request(URL + caminho, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r:
            t = r.read().decode()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"errors": [e.read().decode()[:600]]}


def gql(q, v=None):
    r = http("POST", "/metadata", {"query": q, "variables": v or {}})
    if "errors" in r:
        raise SystemExit("ERRO na API de metadados: " + str(r["errors"])[:500])
    return r["data"]


def metadados():
    d = gql('{ objects(paging:{first:300}) { edges { node { id nameSingular fields(paging:{first:400}) '
            '{ edges { node { id name type options } } } } } } }')
    objetos, campos = {}, {}
    for e in d["objects"]["edges"]:
        objetos[e["node"]["nameSingular"]] = e["node"]["id"]
        for f in e["node"]["fields"]["edges"]:
            campos[(e["node"]["nameSingular"], f["node"]["name"])] = f["node"]
    return objetos, campos


def visoes(objeto_id):
    return gql("query($o:String!){ getViews(objectMetadataId:$o){ id name type "
               "viewFields{ id fieldMetadataId isVisible position viewFieldGroupId } } }", {"o": objeto_id})["getViews"]


def em_uso(plural, filtro):
    r = http("GET", f"/rest/{plural}?limit=1&filter=" + urllib.parse.quote(filtro))
    return bool((r.get("data") or {}).get(plural))


def onde_mostrar(objeto, objetos, campos):
    """(visão, posição, grupo) em que a tag deve aparecer: todos os Kanbans e o painel do negócio."""
    tag = campos.get((objeto, "parceiros"))
    vizinho = campos.get((objeto, VIZINHO_NO_PAINEL))
    alvos = []
    for v in visoes(objetos[objeto]):
        ja = next((f for f in v["viewFields"] if tag and f["fieldMetadataId"] == tag["id"]), None)
        if v["type"] == "KANBAN":
            visiveis = [f["position"] for f in v["viewFields"] if f["isVisible"]]
            # logo depois do título e antes dos demais campos do card
            alvos.append((v, ja, (min(visiveis) + 0.25) if visiveis else 1, None))
        elif v["type"] == "FIELDS_WIDGET" and vizinho:
            viz = next((f for f in v["viewFields"] if f["fieldMetadataId"] == vizinho["id"] and f["isVisible"]), None)
            if viz:
                alvos.append((v, ja, viz["position"] + 0.1, viz["viewFieldGroupId"]))
    return alvos


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    if modo not in ("plano", "aplicar", "desfazer", "webhook"):
        sys.exit(__doc__)
    print(f"ambiente: {AMBIENTE} ({URL})")
    if modo == "webhook":
        return webhook(sys.argv[2:])
    objetos, campos = metadados()

    if modo == "desfazer":
        for c in CAMPOS:
            f = campos.get((c["objeto"], c["name"]))
            if not f:
                print(f"{c['objeto']}.{c['name']}: já não existe")
            elif em_uso(c["plural"], c["filtro_uso"]):
                print(f"{c['objeto']}.{c['name']}: em uso, NÃO removido")
            else:
                gql("mutation($i: UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }",
                    {"i": {"id": f["id"], "update": {"isActive": False}}})
                gql("mutation($i: DeleteOneFieldInput!){ deleteOneField(input:$i){ id } }", {"i": {"id": f["id"]}})
                print(f"{c['objeto']}.{c['name']}: removido")
        for w in gql("{ webhooks { id targetUrl description } }")["webhooks"]:
            if w.get("description") == DESCRICAO_WEBHOOK:
                gql("mutation($id: UUID!){ deleteWebhook(id:$id){ id } }", {"id": w["id"]})
                print(f"webhook removido: {w['targetUrl']}")
        return

    for c in CAMPOS:
        f = campos.get((c["objeto"], c["name"]))
        if f:
            if f["type"] != c["type"]:
                raise SystemExit(f"{c['objeto']}.{c['name']} existe com tipo {f['type']} (esperava {c['type']}): pare e confira")
            print(f"{c['objeto']}.{c['name']}: já existe")
            continue
        print(f"{c['objeto']}.{c['name']}: a criar ({c['type']}, \"{c['label']}\")")
        if modo == "aplicar":
            campo = {k: c[k] for k in ("type", "name", "label", "description", "icon")}
            campo["objectMetadataId"] = objetos[c["objeto"]]
            if "options" in c:
                campo["options"] = c["options"]
            gql("mutation($i: CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }", {"i": {"field": campo}})
            print("    ok")

    if modo == "aplicar":
        objetos, campos = metadados()
    for objeto in ("negociacao", "analiseJuridica"):
        tag = campos.get((objeto, "parceiros"))
        for v, ja, pos, grupo in onde_mostrar(objeto, objetos, campos):
            # O Twenty põe o campo novo sozinho no fim do painel: lá ele conta como "não no lugar"
            no_lugar = ja and ja["isVisible"] and (grupo is None or ja["viewFieldGroupId"] == grupo)
            if no_lugar:
                print(f"{objeto} / {v['name']}: tag já visível")
                continue
            print(f"{objeto} / {v['name']} ({v['type']}): mostrar a tag")
            if modo != "aplicar" or not tag:
                continue
            if ja:
                mudanca = {"isVisible": True, "position": pos}
                if grupo:
                    mudanca["viewFieldGroupId"] = grupo
                gql("mutation($i: UpdateViewFieldInput!){ updateViewField(input:$i){ id } }",
                    {"i": {"id": ja["id"], "update": mudanca}})
            else:
                entrada = {"id": str(uuid.uuid4()), "viewId": v["id"], "fieldMetadataId": tag["id"],
                           "position": pos, "isVisible": True}
                if grupo:
                    entrada["viewFieldGroupId"] = grupo
                gql("mutation($i: CreateViewFieldInput!){ createViewField(input:$i){ id } }", {"i": entrada})
            print("    ok")
    if modo == "plano":
        print("\n(nada gravado; rode 'aplicar' para criar)")


def webhook(args):
    if len(args) < 2 or not args[0].startswith("https://") and not args[0].startswith("http://localhost"):
        sys.exit("Uso: webhook <url do app>/api/parceiros/webhook/twenty <segredo>")
    url, segredo = args[0], args[1]
    if len(segredo) < 24:
        sys.exit("O segredo precisa ter pelo menos 24 caracteres (ex.: openssl rand -hex 24).")
    existentes = [w for w in gql("{ webhooks { id targetUrl operations description } }")["webhooks"]
                  if w.get("description") == DESCRICAO_WEBHOOK]
    for w in existentes:
        print(f"já existe: {w['targetUrl']} {w['operations']}")
    if any(w["targetUrl"] == url for w in existentes):
        print("nada a fazer (para trocar o segredo, rode 'desfazer' e cadastre de novo)")
        return
    gql("mutation($i: CreateWebhookInput!){ createWebhook(input:$i){ id } }",
        {"i": {"targetUrl": url, "operations": OPERACOES_WEBHOOK, "description": DESCRICAO_WEBHOOK, "secret": segredo}})
    print(f"webhook cadastrado: {url} {OPERACOES_WEBHOOK}")


if __name__ == "__main__":
    main()
