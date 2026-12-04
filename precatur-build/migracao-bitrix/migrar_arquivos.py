"""Arquivos do Bitrix -> aba Arquivos do Twenty (pasta do precatório), com o tipo de documento.

Roda depois do migrar.py negocios (usa o mesmo estado). Retomável: arquivo já enviado não sobe de novo.
O conteúdo vai direto do Bitrix para o armazenamento do Twenty (R2), por URL assinada; nada passa pela VM.
Não precisa do modo migração (o time pode usar o CRM enquanto os arquivos sobem).

Uso:  /usr/bin/python3 -I migrar_arquivos.py plano  --ambiente hml|prd
      /usr/bin/python3 -I migrar_arquivos.py enviar --ambiente hml|prd --sim [--limite N] [--ate 06:30] [--paralelo 4]
  --limite N   só os N primeiros negócios (teste)
  --ate HH:MM  para de pegar arquivos novos nesse horário (para não invadir o expediente)
Os anexos dos comentários precisam do escopo "disk" no webhook do Bitrix; sem ele, ficam de fora e o
script avisa (o nome do arquivo já está no comentário migrado).
"""
import json
import os
import re
import sys
import tempfile
import threading
import time
import socket
import urllib.error
import urllib.parse
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, "..", "jornada-lead-local"))


def _opcao(nome, padrao, conv=int):
    if nome in sys.argv:
        i = sys.argv.index(nome)
        v = conv(sys.argv[i + 1])
        del sys.argv[i:i + 2]
        return v
    return padrao


LIMITE = _opcao("--limite", None)
ATE = _opcao("--ate", None, str)
PARALELO = _opcao("--paralelo", 4)

from _ambiente import carregar  # noqa: E402
import descobrir as bx  # noqa: E402
from de_para_arquivos import tipo_do_campo  # noqa: E402
from twenty_api import ErroTwenty, Twenty  # noqa: E402

cfg, URL, AMBIENTE, _ = carregar()
TW = Twenty(URL, cfg["TWENTY_API_KEY"])
MODO = sys.argv[1] if len(sys.argv) > 1 else "plano"
SALVADOR = AMBIENTE.endswith("-salvador")
ESTADO_ARQ = os.path.join(AQUI, "saida", f"estado_{AMBIENTE}.json")
TRAVA = threading.Lock()


def log(*a):
    print(datetime.now().strftime("%H:%M:%S"), *a, flush=True)


def agora():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def salvar(e):
    with TRAVA:
        tmp = ESTADO_ARQ + ".tmp"
        json.dump(e, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
        os.replace(tmp, ESTADO_ARQ)


def passou_da_hora():
    if not ATE:
        return False
    h, m = map(int, ATE.split(":"))
    n = datetime.now()
    return (n.hour, n.minute) >= (h, m) and n.hour < 12  # janela noturna: vale até o meio-dia


def rotulos_de_arquivo():
    campos = bx.chamar("crm.deal.fields")["result"]
    return {k: (v.get("listLabel") or v.get("formLabel") or v.get("title") or k).strip()
            for k, v in campos.items() if v.get("type") == "file"}


def arquivos_dos_negocios(ids, rotulos):
    """[{deal, campo, rotulo, fileId, url}] lendo crm.item.get em chamadas batch de 50."""
    saida = []
    for i in range(0, len(ids), 50):
        cmds = {f"d{x}": f"crm.item.get?entityTypeId=2&id={x}&useOriginalUfNames=Y" for x in ids[i:i + 50]}
        res, _ = bx.lote_de_comandos(cmds)
        for chave, r in (res or {}).items():
            item = (r or {}).get("item") or {}
            for campo, rotulo in rotulos.items():
                v = item.get(campo)
                for f in (v if isinstance(v, list) else [v] if v else []):
                    if isinstance(f, dict) and f.get("urlMachine"):
                        saida.append({"deal": chave[1:], "campo": campo, "rotulo": rotulo,
                                      "fileId": str(f.get("id")), "url": f["urlMachine"]})
    return saida


def nome_do_download(resp, padrao):
    cd = resp.headers.get("Content-Disposition") or ""
    m = re.search(r"filename\*=(?:UTF-8'')?([^;]+)", cd, re.I)
    if m:
        return urllib.parse.unquote(m.group(1).strip('"'))
    m = re.search(r'filename="?([^";]+)"?', cd, re.I)
    if m:
        try:
            return m.group(1).encode("latin-1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            return m.group(1)
    return padrao


def baixar(url, destino):
    for t in range(4):
        try:
            with urllib.request.urlopen(url, timeout=600) as r:
                tipo = r.headers.get("Content-Type") or ""
                if "text/html" in tipo:
                    raise RuntimeError("o Bitrix devolveu uma página em vez do arquivo")
                nome = nome_do_download(r, None)
                tam = 0
                with open(destino, "wb") as f:
                    while True:
                        bloco = r.read(1 << 20)
                        if not bloco:
                            break
                        f.write(bloco)
                        tam += len(bloco)
                return nome, tam
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if t == 3:
                raise
            time.sleep(5 * (t + 1))


# Freio: o servidor do PRD repassa o upload ao R2 e, quando entope, todos os envios
# param de responder (e os downloads também). Se 3 envios estourarem o tempo, paramos
# tudo em vez de empilhar mais conexões presas no servidor.
TRAVOU = threading.Event()
_estouros = [0]


def subir(caminho, nome, tamanho, campo_files_id):
    alvo = TW.meta(
        "mutation($n:String!,$s:Float!,$f:FileFolder!,$m:String){ createFileUpload(filename:$n,size:$s,fileFolder:$f,fieldMetadataId:$m)"
        "{ fileId uploadUrl contentType } }",
        {"n": nome, "s": float(tamanho), "f": "FilesField", "m": campo_files_id})["createFileUpload"]
    for t in range(4):
        try:
            with open(caminho, "rb") as f:
                rq = urllib.request.Request(alvo["uploadUrl"], data=f, method="PUT",
                                            headers={"Content-Type": alvo["contentType"], "Content-Length": str(tamanho)})
                with urllib.request.urlopen(rq, timeout=90 + tamanho / 200_000):
                    break
        except (TimeoutError, socket.timeout):
            with TRAVA:
                _estouros[0] += 1
                if _estouros[0] >= 3:
                    TRAVOU.set()
            raise
        except (urllib.error.URLError, ConnectionError) as ex:
            if isinstance(getattr(ex, "reason", None), (TimeoutError, socket.timeout)):
                with TRAVA:
                    _estouros[0] += 1
                    if _estouros[0] >= 3:
                        TRAVOU.set()
                raise
            if t == 3:
                raise
            time.sleep(5 * (t + 1))
    TW.meta("mutation($id:String!){ completeFileUpload(fileId:$id){ id } }", {"id": alvo["fileId"]})
    return alvo["fileId"]


def campo_files_do_anexo():
    q = "{ objects(paging:{first:200}){ edges{ node{ nameSingular fields(paging:{first:400}){ edges{ node{ id name type options } } } } } } }"
    for e in TW.meta(q)["objects"]["edges"]:
        if e["node"]["nameSingular"] == "attachment":
            campos = {f["node"]["name"]: f["node"] for f in e["node"]["fields"]["edges"]}
            tipo = campos.get("tipoDocumento")
            return campos["file"]["id"], {o["value"] for o in tipo["options"]} if tipo else set()
    sys.exit("objeto attachment não encontrado")


def enviar_um(a, estado, campo_files_id, tipos_validos, pasta_tmp):
    chave = f"campo:{a['deal']}:{a['campo']}:{a['fileId']}"
    deal = estado["deals"][a["deal"]]
    tipo, _ = tipo_do_campo(a["rotulo"])
    if tipo not in tipos_validos:
        tipo = "OUTRO"
    tmp = os.path.join(pasta_tmp, uuid.uuid4().hex)
    try:
        nome, tam = baixar(a["url"], tmp)
        nome = nome or f"{a['rotulo']} {a['fileId']}"
        if (tipo == "OUTRO" or SALVADOR) and a["rotulo"].lower() not in nome.lower():
            nome = f"{a['rotulo']} - {nome}"
        file_id = subir(tmp, nome, tam, campo_files_id)
        anexo = str(uuid.uuid4())
        dados = {"id": anexo, "name": nome[:250], "file": [{"fileId": file_id, "label": nome[:250]}]}
        if SALVADOR:
            dados["targetOportunidadeSalvadorId"] = deal["negociacao"]
        else:
            dados.update({"tipoDocumento": tipo, "targetPrecatorioId": deal["precatorio"]})
        if not tipos_validos and not SALVADOR:
            dados.pop("tipoDocumento", None)
        TW.gql("mutation($d:AttachmentCreateInput!){ createAttachment(data:$d){ id } }", {"d": dados})
        with TRAVA:
            estado.setdefault("arquivos", {})[chave] = anexo
            estado.setdefault("criados", {}).setdefault("attachments", []).append(anexo)
        return tam, None
    except Exception as ex:  # noqa: BLE001  (um arquivo ruim não para os outros)
        return 0, f"negócio {a['deal']} / {a['rotulo']}: {str(ex)[:200]}"
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def main():
    estado = json.load(open(ESTADO_ARQ, encoding="utf-8")) if os.path.exists(ESTADO_ARQ) else {}
    deals = sorted(estado.get("deals", {}), key=int)
    if not deals:
        sys.exit("Nenhum negócio migrado ainda neste ambiente: rode antes o migrar.py negocios.")
    if LIMITE:
        deals = deals[:LIMITE]
    rotulos = rotulos_de_arquivo()
    log(f"lendo os arquivos de {len(deals)} negócios no Bitrix...")
    lista = arquivos_dos_negocios(deals, rotulos)
    feitos = estado.get("arquivos", {})
    pendentes = [a for a in lista if f"campo:{a['deal']}:{a['campo']}:{a['fileId']}" not in feitos]
    log(f"{len(lista)} arquivos nos campos; {len(lista) - len(pendentes)} já enviados; {len(pendentes)} a enviar")
    if MODO == "plano":
        from collections import Counter
        print(Counter(tipo_do_campo(a["rotulo"])[0] for a in pendentes).most_common())
        return
    if MODO != "enviar":
        sys.exit(__doc__)

    campo_files_id, tipos_validos = campo_files_do_anexo()
    pasta_tmp = tempfile.mkdtemp(prefix="migracao-arquivos-")
    lote_id = str(uuid.uuid4())
    numero = 1000 + len([k for k in estado.get("lotes_arquivos", {})]) + 1
    with TRAVA:
        estado.setdefault("lotes_arquivos", {})[str(numero)] = {"inicio": agora()}
    try:
        TW.criar("loteMigracao", "lotesMigracao", [{"id": lote_id, "name": f"Arquivos {numero - 1000}", "numero": numero,
                                                    "status": "EM_ANDAMENTO", "funil": "Arquivos", "negociosTotal": len(deals),
                                                    "negociosOk": 0, "negociosErro": 0, "comentarios": 0, "arquivos": 0,
                                                    "arquivosErro": 0, "bytes": 0, "iniciadoEm": agora()}])
    except ErroTwenty as ex:
        log("aviso: lote não criado na tela:", ex)
    ok = bytes_ = 0
    erros = []
    ultimo_aviso = time.time()
    with ThreadPoolExecutor(PARALELO) as pool:
        futuros = {}
        for a in pendentes:
            futuros[pool.submit(lambda a=a: (0, "parado pelo horário") if passou_da_hora() or TRAVOU.is_set()
                                else enviar_um(a, estado, campo_files_id, tipos_validos, pasta_tmp))] = a
        for fut in as_completed(futuros):
            tam, erro = fut.result()
            if erro == "parado pelo horário":
                continue
            if erro:
                erros.append(erro)
            else:
                ok += 1
                bytes_ += tam
            if time.time() - ultimo_aviso > 30:
                ultimo_aviso = time.time()
                salvar(estado)
                log(f"  {ok} enviados ({bytes_ / 1e9:.2f} GB), {len(erros)} erros, de {len(pendentes)}")
                try:
                    TW.atualizar("loteMigracao", lote_id, {"arquivos": ok, "arquivosErro": len(erros), "bytes": bytes_})
                except ErroTwenty:
                    pass
    salvar(estado)
    estado.setdefault("lotes_arquivos", {})[str(numero)] = {"ok": ok, "erros": erros[:200], "bytes": bytes_, "fim": agora()}
    salvar(estado)
    try:
        TW.atualizar("loteMigracao", lote_id, {"status": "CONCLUIDO" if not erros else "COM_ERROS", "arquivos": ok,
                                               "arquivosErro": len(erros), "bytes": bytes_, "concluidoEm": agora(),
                                               "erros": "\n".join(erros)[:5000] or None})
    except ErroTwenty:
        pass
    os.rmdir(pasta_tmp)
    if TRAVOU.is_set():
        log("PARADO: o servidor parou de responder aos uploads (3 estouros de tempo). Reinicie o twenty-prd antes de retomar.")
    log(f"fim: {ok} arquivos ({bytes_ / 1e9:.2f} GB), {len(erros)} erros" + (f"; 1º: {erros[0]}" if erros else ""))
    restantes = len(pendentes) - ok - len(erros)
    if restantes > 0:
        log(f"{restantes} ficaram para a próxima rodada (horário); rode o mesmo comando de novo")


if __name__ == "__main__":
    main()
