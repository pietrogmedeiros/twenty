"""Cliente mínimo da API do Twenty para a migração (GraphQL de dados e de metadados)."""
import json
import time
import urllib.error
import urllib.request


class ErroTwenty(Exception):
    pass


class Twenty:
    def __init__(self, url, chave):
        self.url = url.rstrip("/")
        self.chave = chave
        self.chamadas = 0

    def _post(self, caminho, corpo, tentativas=4):
        dados = json.dumps(corpo).encode()
        for t in range(tentativas):
            self.chamadas += 1
            rq = urllib.request.Request(self.url + caminho, data=dados, method="POST",
                                        headers={"Authorization": "Bearer " + self.chave, "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(rq, timeout=180) as r:
                    return json.loads(r.read().decode() or "{}")
            except urllib.error.HTTPError as e:
                texto = e.read().decode(errors="replace")
                if e.code in (429, 502, 503, 504) and t < tentativas - 1:
                    time.sleep(3 * (t + 1))
                    continue
                try:
                    return json.loads(texto)
                except ValueError:
                    raise ErroTwenty(f"HTTP {e.code}: {texto[:300]}")
            except (urllib.error.URLError, TimeoutError) as e:
                if t < tentativas - 1:
                    time.sleep(3 * (t + 1))
                    continue
                raise ErroTwenty(f"rede: {e}")

    def gql(self, query, variaveis=None):
        r = self._post("/graphql", {"query": query, "variables": variaveis or {}})
        if r.get("errors"):
            raise ErroTwenty("; ".join(str(e.get("message", e))[:300] for e in r["errors"]))
        return r.get("data") or {}

    def meta(self, query, variaveis=None):
        r = self._post("/metadata", {"query": query, "variables": variaveis or {}})
        if r.get("errors"):
            raise ErroTwenty("; ".join(str(e.get("message", e))[:300] for e in r["errors"]))
        return r.get("data") or {}

    @staticmethod
    def _cap(nome):
        return nome[0].upper() + nome[1:]

    def criar(self, singular, plural, registros):
        """Cria em lotes de 50 (ids vêm nos registros). Devolve (ok_ids, [(registro, erro)])."""
        ok, erros = [], []
        q = f"mutation($d:[{self._cap(singular)}CreateInput!]!){{ create{self._cap(plural)}(data:$d){{ id }} }}"
        for i in range(0, len(registros), 50):
            parte = registros[i:i + 50]
            try:
                self.gql(q, {"d": parte})
                ok += [r["id"] for r in parte]
            except ErroTwenty:
                # um registro ruim derruba o lote inteiro: tenta um a um para isolar
                for r in parte:
                    try:
                        self.gql(q, {"d": [r]})
                        ok.append(r["id"])
                    except ErroTwenty as e:
                        erros.append((r, str(e)))
        return ok, erros

    def atualizar(self, singular, id_, dados):
        q = f"mutation($id:UUID!,$d:{self._cap(singular)}UpdateInput!){{ update{self._cap(singular)}(id:$id,data:$d){{ id }} }}"
        return self.gql(q, {"id": id_, "d": dados})

    def destruir(self, plural, ids):
        q = f"mutation($ids:[UUID!]!){{ destroy{self._cap(plural)}(filter:{{id:{{in:$ids}}}}){{ id }} }}"
        n = 0
        for i in range(0, len(ids), 50):
            n += len(self.gql(q, {"ids": ids[i:i + 50]}).get(f"destroy{self._cap(plural)}") or [])
        return n

    # Arquivo: sobe direto para o armazenamento (URL assinada) e devolve o fileId
    def subir_arquivo(self, nome, conteudo, campo_files_id):
        alvo = self.meta(
            "mutation($n:String!,$s:Float!,$f:FileFolder!,$m:String){ createFileUpload(filename:$n,size:$s,fileFolder:$f,fieldMetadataId:$m)"
            "{ fileId uploadUrl contentType } }",
            {"n": nome, "s": float(len(conteudo)), "f": "FilesField", "m": campo_files_id})["createFileUpload"]
        for t in range(4):
            try:
                rq = urllib.request.Request(alvo["uploadUrl"], data=conteudo, method="PUT",
                                            headers={"Content-Type": alvo["contentType"]})
                with urllib.request.urlopen(rq, timeout=1800):
                    break
            except (urllib.error.URLError, TimeoutError):
                if t == 3:
                    raise
                time.sleep(5 * (t + 1))
        self.meta("mutation($id:String!){ completeFileUpload(fileId:$id){ id } }", {"id": alvo["fileId"]})
        return alvo["fileId"]
