"""Função "Diretoria" (pedido do Victor, 07/12/2026).

Pode: ver todos os objetos e registros, inclusive campos escondidos de outras funções, e editar
registros (ex.: "Confirmação do diretor comercial" do aceite). Sobe e baixa arquivos.
Não pode: abrir Configurações (funções, membros, campos, chaves de API, webhooks), mexer em
automações (workflows ficam presos ao flag WORKFLOWS, que esta função não tem), apagar registros
nem apagar para sempre.

Exceções por objeto:
  loteMigracao  sem acesso (só Admin, como nas outras funções)
  leituraChat   pode apagar: é a marcação de lido do bate-papo, não um registro de negócio

Uso:  python -I twenty_local_funcao_diretoria.py plano|aplicar --ambiente prd [--sim] [--funcao diretoria|coordenacao-juridica]
(coordenacao-juridica: igual à Diretoria e ainda apaga tarefa, análise jurídica, pós-compra e direito creditório)
Idempotente: se a função já existe, só acerta as permissões.
"""
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, _ = carregar()
MODO = sys.argv[1] if len(sys.argv) > 1 else "plano"

FUNCAO = "diretoria"
if "--funcao" in sys.argv:
    i = sys.argv.index("--funcao")
    FUNCAO = sys.argv[i + 1]
    del sys.argv[i:i + 2]
    MODO = sys.argv[1] if len(sys.argv) > 1 else "plano"
FUNCOES = {
    "diretoria": ("Diretoria", "Vê e edita todos os registros; sem Configurações, automações nem exclusão",
                  "IconBriefcase", []),
    # Kerollynn (07/12): acesso a tudo como a Diretoria + o que a função Jurídico já pode apagar
    "coordenacao-juridica": ("Coordenação Jurídica",
                             "Vê e edita todos os registros; apaga só o que o Jurídico apaga; sem Configurações nem automações",
                             "IconGavel", ["task", "analiseJuridica", "acompanhamentoPosCompra", "direitoCreditorio"]),
}
if FUNCAO not in FUNCOES:
    sys.exit(f"--funcao deve ser uma de {list(FUNCOES)}")
ROTULO, DESCRICAO, ICONE, PODE_APAGAR = FUNCOES[FUNCAO]
PAPEL = {
    "label": ROTULO,
    "description": DESCRICAO,
    "icon": ICONE,
    "canUpdateAllSettings": False,
    "canAccessAllTools": False,
    "canReadAllObjectRecords": True,
    "canUpdateAllObjectRecords": True,
    "canSoftDeleteAllObjectRecords": False,
    "canDestroyAllObjectRecords": False,
    "canBeAssignedToUsers": True,
    "canBeAssignedToAgents": False,
    "canBeAssignedToApiKeys": False,
}
FLAGS = ["UPLOAD_FILE", "DOWNLOAD_FILE"]
POR_OBJETO = {
    "loteMigracao": dict(canReadObjectRecords=False, canUpdateObjectRecords=False,
                         canSoftDeleteObjectRecords=False, canDestroyObjectRecords=False),
    "leituraChat": dict(canReadObjectRecords=True, canUpdateObjectRecords=True,
                        canSoftDeleteObjectRecords=True, canDestroyObjectRecords=False),
}
for _nome in PODE_APAGAR:
    POR_OBJETO[_nome] = dict(canReadObjectRecords=True, canUpdateObjectRecords=True,
                             canSoftDeleteObjectRecords=True, canDestroyObjectRecords=False)


def gql(query, variables=None):
    req = urllib.request.Request(
        URL + "/metadata",
        data=json.dumps({"query": query, "variables": variables or {}}).encode(),
        headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"},
    )
    resposta = json.load(urllib.request.urlopen(req, timeout=60))
    if resposta.get("errors"):
        sys.exit("ERRO: " + json.dumps(resposta["errors"], ensure_ascii=False)[:600])
    return resposta["data"]


dados = gql("""{ getRoles { id label canUpdateAllSettings canReadAllObjectRecords canUpdateAllObjectRecords
  canSoftDeleteAllObjectRecords canDestroyAllObjectRecords permissionFlags { flag }
  objectPermissions { objectMetadataId canReadObjectRecords canUpdateObjectRecords canSoftDeleteObjectRecords } }
  objects(paging:{first:300}){ edges{ node{ id nameSingular } } } }""")
objetos = {e["node"]["nameSingular"]: e["node"]["id"] for e in dados["objects"]["edges"]}
existente = next((r for r in dados["getRoles"] if r["label"] == ROTULO), None)

print(f"função {ROTULO}: {'já existe (' + existente['id'] + ')' if existente else 'a criar'}")
print(f"  flags: {FLAGS}")
for nome, p in POR_OBJETO.items():
    print(f"  {nome}: {'existe' if nome in objetos else 'NÃO EXISTE neste workspace (pula)'} -> {p}")
if MODO == "plano":
    sys.exit(0)
if MODO != "aplicar":
    sys.exit("modo desconhecido: use plano ou aplicar")

if existente:
    papel_id = existente["id"]
    atualizacao = {k: v for k, v in PAPEL.items() if k != "label"}
    gql("mutation($i: UpdateRoleInput!){ updateOneRole(updateRoleInput:$i){ id } }",
        {"i": {"id": papel_id, "update": atualizacao}})
else:
    papel_id = gql("mutation($i: CreateRoleInput!){ createOneRole(createRoleInput:$i){ id } }",
                   {"i": PAPEL})["createOneRole"]["id"]
print("função:", papel_id)

gql("mutation($i: UpsertPermissionFlagsInput!){ upsertPermissionFlags(upsertPermissionFlagsInput:$i){ flag } }",
    {"i": {"roleId": papel_id, "permissionFlagKeys": FLAGS}})
permissoes = [{"objectMetadataId": objetos[n], **p} for n, p in POR_OBJETO.items() if n in objetos]
if permissoes:
    gql("mutation($i: UpsertObjectPermissionsInput!){ upsertObjectPermissions(upsertObjectPermissionsInput:$i){ objectMetadataId } }",
        {"i": {"roleId": papel_id, "objectPermissions": permissoes}})

final = next(r for r in gql("""{ getRoles { id label canUpdateAllSettings canReadAllObjectRecords canUpdateAllObjectRecords
  canSoftDeleteAllObjectRecords canDestroyAllObjectRecords permissionFlags { flag }
  objectPermissions { objectMetadataId canReadObjectRecords canUpdateObjectRecords canSoftDeleteObjectRecords } } }""")["getRoles"]
             if r["id"] == papel_id)
nomes = {v: k for k, v in objetos.items()}
print(json.dumps({**final, "objectPermissions": [{**o, "objectMetadataId": nomes.get(o["objectMetadataId"])}
                                                  for o in final["objectPermissions"]]}, ensure_ascii=False, indent=1))
