"""Deixa o objeto "Lote de migração" (loteMigracao) visível só para administradores.

Uso:  /usr/bin/python3 -I restringir_lotes.py plano|aplicar|desfazer --ambiente hml|prd [--sim]
Em cada role que não é de administrador, grava no loteMigracao: sem ler, editar, apagar ou destruir.
Sem leitura o objeto some do menu, da busca e da tela /migracao, e a API recusa.
Administrador = role "Admin" ou role que pode mudar todas as configurações (canUpdateAllSettings).
upsertObjectPermissions SUBSTITUI a lista da role, então reenvia as permissões atuais junto.
Backup das permissões anteriores em backups_twenty/<ambiente>/lotes_permissoes_antes.json.
"""
import json
import os
import sys
import urllib.error
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, "..", "jornada-lead-local"))
from _ambiente import carregar  # noqa: E402

cfg, URL, AMBIENTE, PASTA_BACKUP = carregar()
BKP = os.path.join(PASTA_BACKUP, "lotes_permissoes_antes.json")
CAMPOS = ("canReadObjectRecords", "canUpdateObjectRecords", "canSoftDeleteObjectRecords", "canDestroyObjectRecords")


def gql(q, v=None):
    rq = urllib.request.Request(URL + "/metadata", data=json.dumps({"query": q, "variables": v or {}}).encode(),
                                headers={"Authorization": "Bearer " + cfg["TWENTY_API_KEY"], "Content-Type": "application/json"})
    try:
        r = json.load(urllib.request.urlopen(rq, timeout=60))
    except urllib.error.HTTPError as e:
        sys.exit(f"ERRO HTTP {e.code}: {e.read().decode()[:400]}")
    if r.get("errors"):
        sys.exit("ERRO: " + json.dumps(r["errors"], ensure_ascii=False)[:400])
    return r["data"]


def lote_id():
    d = gql("{ objects(paging:{first:200}) { edges { node { id nameSingular } } } }")
    oid = next((e["node"]["id"] for e in d["objects"]["edges"] if e["node"]["nameSingular"] == "loteMigracao"), None)
    if not oid:
        sys.exit("objeto loteMigracao não existe neste ambiente (rode criar_objeto_lotes.py antes)")
    return oid


def roles():
    return gql("""{ getRoles { id label isEditable canUpdateAllSettings canReadAllObjectRecords
        workspaceMembers { id } objectPermissions { objectMetadataId canReadObjectRecords canUpdateObjectRecords
        canSoftDeleteObjectRecords canDestroyObjectRecords } } }""")["getRoles"]


def eh_admin(role):
    return role["label"].strip().lower() == "admin" or role["canUpdateAllSettings"]


def gravar(role, lista):
    gql("mutation($i: UpsertObjectPermissionsInput!){ upsertObjectPermissions(upsertObjectPermissionsInput:$i){ objectMetadataId } }",
        {"i": {"roleId": role["id"], "objectPermissions": lista}})


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "plano"
    oid = lote_id()
    bkp = json.load(open(BKP, encoding="utf-8")) if os.path.exists(BKP) else {}
    for role in roles():
        atuais = [{"objectMetadataId": p["objectMetadataId"], **{c: p[c] for c in CAMPOS}} for p in role["objectPermissions"] or []]
        outras = [p for p in atuais if p["objectMetadataId"] != oid]
        do_lote = next((p for p in atuais if p["objectMetadataId"] == oid), None)
        membros = len(role["workspaceMembers"] or [])
        if eh_admin(role):
            print(f"  {role['label']:28s} ({membros} pessoas): administrador, continua vendo")
            continue
        if modo == "desfazer":
            if role["id"] not in bkp:
                continue
            anterior = bkp[role["id"]]
            gravar(role, outras + ([anterior] if anterior else []))
            print(f"  {role['label']:28s}: permissão anterior restaurada")
            continue
        bloqueado = do_lote and not any(do_lote[c] for c in CAMPOS)
        print(f"  {role['label']:28s} ({membros} pessoas): " + ("já sem acesso" if bloqueado else "vai perder o acesso"))
        if bloqueado or modo != "aplicar":
            continue
        if not role["isEditable"]:
            print("    ATENÇÃO: role não editável, pulada")
            continue
        bkp.setdefault(role["id"], do_lote)
        json.dump(bkp, open(BKP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        gravar(role, outras + [{"objectMetadataId": oid, **{c: False for c in CAMPOS}}])
        print("    ok")


if __name__ == "__main__":
    main()
