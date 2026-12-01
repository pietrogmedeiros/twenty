"""Levantamento (só leitura) do tamanho da migração Bitrix24 -> Twenty.

Uso:  /usr/bin/python3 -I descobrir.py
Lê o webhook de .bitrix.env (ignorado pelo git). Uma chamada por vez, com pausa (PAUSA) entre elas
e nova tentativa com espera crescente se o Bitrix responder QUERY_LIMIT_EXCEEDED.
Grava os dados brutos em saida/ (ignorada pelo git: tem dados pessoais) e imprime só os totais.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict

AQUI = os.path.dirname(os.path.abspath(__file__))
WEBHOOK = [l.split("=", 1)[1].strip() for l in open(os.path.join(AQUI, ".bitrix.env")) if l.startswith("BITRIX_WEBHOOK=")][0]
SAIDA = os.path.join(AQUI, "saida")
PAUSA = 0.6  # ~1,6 chamada/s: abaixo do limite de 2/s do Bitrix
CHAMADAS = 0


def chamar(metodo, params=None):
    global CHAMADAS
    corpo = json.dumps(params or {}).encode()
    for tentativa in range(6):
        time.sleep(PAUSA)
        CHAMADAS += 1
        rq = urllib.request.Request(WEBHOOK + metodo + ".json", data=corpo, headers={"Content-Type": "application/json"})
        try:
            return json.load(urllib.request.urlopen(rq, timeout=60))
        except urllib.error.HTTPError as e:
            texto = e.read().decode(errors="replace")
            if "QUERY_LIMIT_EXCEEDED" in texto or e.code in (429, 503):
                time.sleep(2 ** tentativa)
                continue
            sys.exit(f"ERRO {metodo}: HTTP {e.code} {texto[:300]}")
        except urllib.error.URLError as e:
            time.sleep(2 ** tentativa)
    sys.exit(f"ERRO {metodo}: desisti depois de 6 tentativas")


def listar_por_id(metodo, select, filtro=None):
    """Paginação rápida do Bitrix: ordena por ID e filtra >ID, sem contar o total (start=-1)."""
    itens, ultimo = [], 0
    while True:
        f = dict(filtro or {})
        f[">ID"] = ultimo
        r = chamar(metodo, {"order": {"ID": "ASC"}, "filter": f, "select": select, "start": -1})
        lote = r.get("result") or []
        itens += lote
        if len(lote) < 50:
            return itens
        ultimo = int(lote[-1]["ID"])
        print(f"  {metodo}: {len(itens)}...", flush=True)


def lote_de_comandos(comandos):
    """Até 50 chamadas numa só (método batch). Devolve {chave: resposta}."""
    r = chamar("batch", {"halt": 0, "cmd": comandos})
    return r["result"]["result"], r["result"].get("result_total", {})


def guardar(nome, dado):
    os.makedirs(SAIDA, exist_ok=True)
    json.dump(dado, open(os.path.join(SAIDA, nome), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def main():
    inicio = time.time()
    rel = {}

    # Funis e etapas
    funis = {"0": "Geral (padrão)"}
    for c in chamar("crm.category.list", {"entityTypeId": 2}).get("result", {}).get("categories", []):
        funis[str(c["id"])] = c["name"]
    etapas = {s["STATUS_ID"]: s["NAME"] for s in chamar("crm.status.list", {"filter": {"ENTITY_ID": "DEAL_STAGE"}})["result"]}
    for cid in funis:
        if cid != "0":
            for s in chamar("crm.status.list", {"filter": {"ENTITY_ID": f"DEAL_STAGE_{cid}"}})["result"]:
                etapas[s["STATUS_ID"]] = s["NAME"]

    # Campos do negócio: personalizados e de arquivo
    campos = chamar("crm.deal.fields")["result"]
    uf = {k: v for k, v in campos.items() if k.startswith("UF_")}
    uf_arquivo = [k for k, v in uf.items() if v.get("type") == "file"]
    guardar("campos_deal.json", campos)

    # Negócios
    print("negócios...", flush=True)
    select = ["ID", "CATEGORY_ID", "STAGE_ID", "ASSIGNED_BY_ID", "CREATED_BY_ID", "MODIFY_BY_ID", "CONTACT_ID",
              "COMPANY_ID", "DATE_CREATE", "CLOSED"] + uf_arquivo
    deals = listar_por_id("crm.deal.list", select)
    guardar("deals.json", deals)

    por_funil = Counter(funis.get(str(d["CATEGORY_ID"]), f"funil {d['CATEGORY_ID']}") for d in deals)
    por_etapa = defaultdict(Counter)
    for d in deals:
        por_etapa[funis.get(str(d["CATEGORY_ID"]), d["CATEGORY_ID"])][etapas.get(d["STAGE_ID"], d["STAGE_ID"])] += 1
    anos = Counter((d["DATE_CREATE"] or "")[:4] for d in deals)

    # Arquivos nos campos do negócio
    arquivos_campos = []
    for d in deals:
        for k in uf_arquivo:
            v = d.get(k)
            for item in (v if isinstance(v, list) else [v] if v else []):
                if isinstance(item, dict):
                    arquivos_campos.append({"deal": d["ID"], "campo": k, **item})
    guardar("arquivos_campos.json", arquivos_campos)

    # Usuários
    print("usuários...", flush=True)
    usuarios, start = [], 0
    while True:
        r = chamar("user.get", {"start": start, "FILTER": {}})
        usuarios += r.get("result", [])
        if "next" not in r:
            break
        start = r["next"]
    guardar("usuarios.json", [{k: u.get(k) for k in ("ID", "ACTIVE", "NAME", "LAST_NAME", "EMAIL", "WORK_POSITION", "UF_DEPARTMENT")} for u in usuarios])
    ids_em_deals = Counter()
    for d in deals:
        for k in ("ASSIGNED_BY_ID", "CREATED_BY_ID", "MODIFY_BY_ID"):
            if d.get(k):
                ids_em_deals[str(d[k])] += 1
    responsaveis = Counter(str(d["ASSIGNED_BY_ID"]) for d in deals if d.get("ASSIGNED_BY_ID"))

    # Contatos e empresas
    total_contatos = chamar("crm.contact.list", {"select": ["ID"]}).get("total")
    total_empresas = chamar("crm.company.list", {"select": ["ID"]}).get("total")
    contatos_em_deals = len({d["CONTACT_ID"] for d in deals if d.get("CONTACT_ID")})
    empresas_em_deals = len({d["COMPANY_ID"] for d in deals if d.get("COMPANY_ID")})

    # Comentários da linha do tempo (em lotes de 50 negócios por chamada)
    print("comentários...", flush=True)
    comentarios_por_deal, arquivos_coment = {}, []
    ids = [d["ID"] for d in deals]
    for i in range(0, len(ids), 50):
        cmds = {f"d{x}": "crm.timeline.comment.list?" + urllib.parse.urlencode(
            {"filter[ENTITY_ID]": x, "filter[ENTITY_TYPE]": "deal", "select[]": ["ID", "CREATED", "AUTHOR_ID", "FILES"]}, doseq=True)
            for x in ids[i:i + 50]}
        res, tot = lote_de_comandos(cmds)
        for chave, itens in (res or {}).items():
            x = chave[1:]
            comentarios_por_deal[x] = tot.get(chave, len(itens or []))
            for c in itens or []:
                for f in (c.get("FILES") or {}).values():
                    arquivos_coment.append({"deal": x, "comentario": c["ID"], "nome": f.get("name"), "tamanho": f.get("size")})
        if (i // 50) % 10 == 0:
            print(f"  comentários: {i + 50}/{len(ids)}", flush=True)
    guardar("arquivos_comentarios.json", arquivos_coment)

    # Atividades (ligações, e-mails, reuniões, tarefas do CRM) ligadas a negócios
    tipos = {"1": "reunião", "2": "ligação", "3": "tarefa", "4": "e-mail", "5": "ação", "6": "personalizada"}
    atividades = {}
    for t, nome in tipos.items():
        atividades[nome] = chamar("crm.activity.list", {"filter": {"OWNER_TYPE_ID": 2, "TYPE_ID": t}, "select": ["ID"]}).get("total", 0)
    tarefas = chamar("tasks.task.list", {"select": ["ID"]}).get("total")

    # Tamanho dos arquivos: os dos comentários trazem o tamanho; dos campos, amostra pelo cabeçalho do download
    tam_coment = sum(int(a["tamanho"] or 0) for a in arquivos_coment)
    amostra, tam_amostra = 0, 0
    for a in arquivos_campos[:: max(1, len(arquivos_campos) // 30)][:30]:
        url = a.get("downloadUrl") or a.get("showUrl")
        if not url:
            continue
        url = urllib.parse.urljoin("https://precatur.bitrix24.com.br", url)
        try:
            time.sleep(PAUSA)
            rq = urllib.request.Request(url, headers={"Range": "bytes=0-0"})
            with urllib.request.urlopen(rq, timeout=30) as resp:
                cr = resp.headers.get("Content-Range", "")
                n = int(cr.split("/")[-1]) if "/" in cr else int(resp.headers.get("Content-Length") or 0)
                if n > 1:
                    amostra += 1
                    tam_amostra += n
        except Exception:
            pass
    media_campos = (tam_amostra / amostra) if amostra else None

    rel = {
        "negocios": len(deals), "por_funil": dict(por_funil), "por_etapa": {k: dict(v) for k, v in por_etapa.items()},
        "por_ano": dict(sorted(anos.items())), "fechados": sum(1 for d in deals if d.get("CLOSED") == "Y"),
        "campos_personalizados": len(uf), "campos_de_arquivo": len(uf_arquivo),
        "usuarios_bitrix": len(usuarios), "usuarios_ativos": sum(1 for u in usuarios if u.get("ACTIVE")),
        "usuarios_citados_em_negocios": len(ids_em_deals), "responsaveis_distintos": len(responsaveis),
        "responsaveis": {uid: n for uid, n in responsaveis.most_common()},
        "contatos_total": total_contatos, "contatos_em_negocios": contatos_em_deals,
        "empresas_total": total_empresas, "empresas_em_negocios": empresas_em_deals,
        "comentarios": sum(comentarios_por_deal.values()),
        "negocios_com_comentario": sum(1 for v in comentarios_por_deal.values() if v),
        "arquivos_em_campos": len(arquivos_campos), "arquivos_em_comentarios": len(arquivos_coment),
        "bytes_arquivos_comentarios": tam_coment,
        "media_bytes_arquivo_campo_amostra": media_campos, "amostra_arquivos_campo": amostra,
        "atividades": atividades, "tarefas_total": tarefas,
        "chamadas_bitrix_no_levantamento": CHAMADAS, "segundos": round(time.time() - inicio),
    }
    guardar("relatorio.json", rel)
    nomes = {str(u["ID"]): f"{u.get('NAME','')} {u.get('LAST_NAME','')}".strip() for u in usuarios}
    rel_imp = dict(rel)
    rel_imp["responsaveis"] = {nomes.get(k, k): v for k, v in rel["responsaveis"].items()}
    print(json.dumps(rel_imp, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
