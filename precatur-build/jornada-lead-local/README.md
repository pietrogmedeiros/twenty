# Jornada do lead — metadados (scripts do ambiente local)

Parte das melhorias desta branch não é código: são campos, opções, regras de etapa,
seções do painel, traduções e visões, gravados no banco do Twenty. No ambiente local
eles foram criados por estes scripts. **Todos recusam rodar fora de `http://localhost`**
(e os que usam SQL só falam com o container local `twenty_pg`). Para o PRD, a ideia é
revisarmos juntos e rodar uma versão liberada, campo a campo, com backup antes.

Cada script tem `plano` (só mostra), `aplicar` e `desfazer`/`remover` (quando faz
sentido), e guarda backup em `backups_twenty/` (ignorado pelo git, como os `.env`).

## Configuração

Na mesma pasta dos scripts, um arquivo `.twenty.local.env` (ignorado pelo git):

```
TWENTY_URL=http://localhost:3000
TWENTY_API_KEY=<chave de API do workspace local>
```

Rodar com Python 3: `python -I <script>.py plano`.

## Ordem para levar ao PRD

O código desta branch lê campos e opções novos, então **os metadados vêm antes do código**.
Se o código subir antes, o que já funciona continua funcionando (o advogado jurídico é
gravado à parte da decisão, e o chat só pede relações que existem), mas gravar a etapa
"Pré-análise finalizada" depende de a opção existir.

| # | Script | O que faz | Tipo |
|---|---|---|---|
| 0 | `twenty_backup_esquema.py` | Backup só-leitura do esquema (objetos, campos, visões). Rodar antes de tudo. Lê `.twenty.env`. | leitura |
| 1 | `twenty_local_pre_analise_finalizada.py` | Opção `PRE_ANALISE_FINALIZADA` em `analiseJuridica.status` e `negociacao.decisaoJuridica`, campo `desagioAplicado`, regra da etapa. | API |
| 2 | `twenty_local_estado_civil.py` | Campos `estadoCivil` e `regimeDeBens` na Negociação. | API |
| 3 | `twenty_local_advogado_juridico.py` | Relação `negociacao.advogadoJuridico` (espelho do advogado da análise). | API |
| 4 | `twenty_local_pagamento_negociacao.py` | Relação `pagamento.negociacao` ↔ `negociacao.pagamentos`. | API |
| 5 | `twenty_local_regras_documentos_due.py` | Regras de documentos da Due, Análise definitiva e Aprovado (inclui a certidão de casamento se casado). | API |
| 6 | `twenty_local_moedas_brl.py` | Campos CURRENCY com BRL e 2 casas decimais (o PRD tem o mesmo defeito: abre em USD, sem centavos). | API |
| 7 | `twenty_local_secoes.py` | Seções do painel do card e rótulos encurtados (ids de widget do workspace local: conferir no PRD). | API |
| 8 | `twenty_local_icones.py` | Ícone nos campos antigos do Bitrix. | API |
| 9 | `twenty_local_aba_historico.py` | Aba "Timeline" → "Histórico". | API |
| 10 | `twenty_local_catalogo.py` | Catálogo pt-BR/pt-PT da aplicação Custom em `core."applicationTranslation"` (o `REGISTRATION_ID` é o do workspace local: conferir no PRD). | SQL |
| 11 | `twenty_local_visao_padrao.py` | Kanban como visão padrão dos 7 pipelines (`view.key = INDEX`). | SQL |
| 12 | `twenty_local_unificar_chat.py` | **Depois do código:** move mensagens antigas das conversas próprias (Análise, Pós-compra…) para a conversa do negócio, com a mesma regra da tela. Rodar `plano` primeiro. | API |

A ordem das colunas do Kanban (`viewGroup.position`) foi ajustada à mão no local.

O documento com todas as melhorias, o porquê de cada uma e as duas rodadas de revisão
está com o Victor (`melhorias_crm_local.html`).
