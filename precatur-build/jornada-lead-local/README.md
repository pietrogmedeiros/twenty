# Jornada do lead — metadados (local, HML e PRD)

Parte das melhorias desta branch não é código: são campos, opções, regras de etapa,
seções do painel, traduções e visões, gravados no banco do Twenty. Estes scripts criam isso
no local, no HML e no PRD.

Cada script tem `plano` (só mostra), `aplicar` e `desfazer`/`remover` (quando faz sentido),
e guarda backup em `backups_twenty/<ambiente>/` (ignorado pelo git, como os `.env`).

## Ambientes

Todos aceitam `--ambiente <nome>` (padrão: `local`). A chave fica em `.twenty.<nome>.env`
(ignorado pelo git), na mesma pasta:

```
TWENTY_URL=https://bold-rose-tiger.twenty-hml.ti-preactur.space
TWENTY_API_KEY=<chave de API do workspace>
```

| Nome | Arquivo | Endereço aceito |
|---|---|---|
| `local` | `.twenty.local.env` | `http://localhost...` |
| `hml`, `hml-salvador` | `.twenty.hml.env`, `.twenty.hml-salvador.env` | `https://*.twenty-hml.ti-preactur.space` |
| `prd`, `prd-salvador` | `.twenty.prd.env`, `.twenty.prd-salvador.env` | `https://crm.precatur.pro`, `https://salvador.crm.precatur.pro` |

Fora do local, todo modo que grava exige `--sim`; sem ele só o `plano` roda. O script recusa
um endereço que não seja do ambiente escolhido (ex.: `--ambiente prd` com URL do HML).

Exemplo: `python -I twenty_local_estado_civil.py plano --ambiente hml`, depois
`python -I twenty_local_estado_civil.py aplicar --ambiente hml --sim`.

**SQL:** a API não permite trocar a visão padrão nem gravar o catálogo de traduções. Nesses dois
(10 e 11), no local o script executa no container `twenty_pg`; em HML/PRD ele **só gera um `.sql`**
em `backups_twenty/<ambiente>/` para colar no console do Postgres. O 11 mostra também o comando que
limpa só o cache de visões daquele workspace (o Redis é compartilhado entre HML e PRD: nada de FLUSHALL).
O catálogo é relido sozinho em até 30 s.

## Ordem para levar ao HML e ao PRD

O código desta branch lê campos e opções novos, então **quase todos os metadados vêm antes do código**.
Duas exceções vêm **depois**: o 5, porque o código atual não entende a regra "certidão civil se casado"
e trataria o item como documento sempre faltando, travando Aprovado e Com ressalvas; e o 12.

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 0 | `twenty_backup_esquema.py` | Backup só-leitura do esquema (objetos, campos, visões). | antes de tudo | leitura |
| 1 | `twenty_local_pre_analise_finalizada.py` | Opção `PRE_ANALISE_FINALIZADA` em `analiseJuridica.status` e `negociacao.decisaoJuridica`, campo `desagioAplicado`, regras da etapa; reordena as colunas do Kanban da análise. | antes do código | API |
| 2 | `twenty_local_estado_civil.py` | Campos `estadoCivil` e `regimeDeBens` na Negociação. | antes do código | API |
| 3 | `twenty_local_advogado_juridico.py` | Relação `negociacao.advogadoJuridico` (espelho do advogado da análise). | antes do código | API |
| 4 | `twenty_local_pagamento_negociacao.py` | Relação `pagamento.negociacao` ↔ `negociacao.pagamentos`. | antes do código | API |
| 6 | `twenty_local_moedas_brl.py` | Campos CURRENCY com BRL e 2 casas decimais (o PRD abre em USD, sem centavos). | antes do código | API |
| 7 | `twenty_local_secoes.py` | Seções do painel do card e rótulos encurtados (o widget é achado pela API). | antes do código | API |
| 8 | `twenty_local_icones.py` | Ícone nos campos antigos do Bitrix. | antes do código | API |
| 9 | `twenty_local_aba_historico.py` | Aba "Timeline" → "Histórico". | antes do código | API |
| 10 | `twenty_local_catalogo.py` | Catálogo pt-BR/pt-PT da aplicação Custom (o registro da aplicação é achado no próprio SQL). | antes do código | SQL |
| 11 | `twenty_local_visao_padrao.py` | Kanban como visão padrão dos 7 pipelines (`view.key = INDEX`). | antes do código | SQL |
| 13 | `twenty_local_decisao_etapa.py` | Decisão jurídica do negócio mostra a etapa: "Aguardando pré-análise" (rótulo novo do `AGUARDANDO`), "Aguardando Due" e "Aguardando análise definitiva"; corrige os negócios que já estão na Due/Definitiva. Pode rodar de novo depois do deploy. | antes do código (dez/2026) | API |
| 5 | `twenty_local_regras_documentos_due.py` | Regras de documentos da Due, Análise definitiva e Aprovado (inclui a certidão de casamento se casado). | **depois do código** | API |
| 12 | `twenty_local_unificar_chat.py` | Move mensagens antigas das conversas próprias (Análise, Pós-compra…) para a conversa do negócio, com a mesma regra da tela, e ajusta as leituras (contador de não lidas) sem esconder nenhuma não lida. Rodar `plano` primeiro. | **depois do código** | API |

A ordem das demais colunas do Kanban (`viewGroup.position`) foi ajustada à mão no local.

### Rodada de 07/12 (branch `feat/precatur-melhorias-0712`)

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 14 | `twenty_local_tipos_documento.py` | 9 tipos novos de anexo: Cálculo homologado, Cálculo atualizado e uma certidão por tipo (as 7 da seção Certidões). A aba Arquivos passa a ter blocos por etapa dentro de Comercial/Jurídico. Rodar também em `prd-salvador`. | antes do código | API |
| 15 | `twenty_local_honorarios.py` | Cria `honorariosContratuaisValor` ("Honorários contratuais (R$)"; **preenchido pela pré-análise**, que grava com chave de API, ou digitado pelo advogado; desde o 28, editável na tela) e desativa o antigo `calculoHonorarios` (vazio). Não é calculado no CRM: o "Cálculo atualizado" já é o líquido. | antes do código | API |
| 18 | `twenty_local_analise_ajustes_0712.py` | Regra "Pré-análise finalizada" passa a exigir só o valor líquido (deságio é do Comercial); "Risco" sai do cartão do "Kanban Jurídico por Status"; desativa "Valor líquido estimado" (vazio; duplicava o líquido). | antes do 7 | API |
| 19 | `twenty_local_campos_bitrix_extra.py` | Campos novos na Negociação: "Criado por (Bitrix)" e "ID externo (Callix/WhatsApp)", preenchidos pelo backup do Bitrix (plano `backups_twenty/campos_bitrix_extra.json`, fora do git). O ID externo vai um por chamada (~30 min). | antes do 7 | API (dados) |
| 20 | `twenty_local_regras_0712.py` | Negociação → Jurídico deixa de exigir o Nº do precatório; Análise → Due passa a exigir Documento pessoal **e Processo do precatório** (o Aceite usa essa regra, então também passa a exigir o processo). | depois do código | API |
| 21 | `twenty_local_campos_desativados_0712.py` | Desativa `negociacao.resposta` ("3. Resposta", sobra do Bitrix, vazio). Rodar antes do 7 (seções). | antes do 7 | API |
| 24 | `twenty_local_motivo_reprovacao.py` | **Reprovar a análise exige o motivo.** Campos `motivoReprovacao` (lista) e `detalheReprovacao` (texto) na Análise jurídica e a regra "Análise Jurídica → Reprovado" exigindo o motivo. Com o código desta rodada, o negócio vai para Perdido com Motivo da perda "Análise jurídica recusada" e o Detalhe "Reprovado no jurídico por <pessoa>: <motivo> — <detalhe>", e o aviso ao closer traz o motivo. As opções também estão em `PRECATUR_JURIDICO_REJECTION_REASON_LABELS`: mudar nos dois lugares. Depois rodar o 7 (seção "Reprovação"). | antes do 7; a regra pode ir antes do código (só exige o campo na tela) | API |
| 25 | `twenty_local_reclassificar_processo.py` | **Anexos do "Anexo - Processo" viram "Processo".** A migração mandou 3.011 anexos desse campo do Bitrix para "Processo de precatório" (regra genérica do `de_para_arquivos.py`, já corrigida). Plano `backups_twenty/reclassificar_processo_plano.json` (fora do git, pedir ao Victor), montado com o manifesto do backup do Bitrix. Só troca o que ainda está como `PROCESSO_PRECATORIO`; `desfazer` volta pelo backup do `aplicar`. **Avisar o time antes:** 109 casos em andamento passam a pedir o processo do precatório de verdade (trava do Aceite, Due, Aprovado). | **logo depois do deploy desta tela** (antes dele o "Processo" aparece em "Outros") | API (dados) |
| 26 | `twenty_local_perdido_comercial.py` | **Perdido no comercial e negócio recuperado** (combinado com o Victor em 09/12). Etapa "Perdido no comercial" na Análise jurídica (depois de Reprovado), campo `etapaAntesPerdaComercial` (texto, o sistema preenche) e a tag "Recuperado" no negócio. Com o código desta rodada: negócio vai para Perdido → a análise vai para "Perdido no comercial" guardando a etapa (a decisão do negócio não muda); negócio sai de Perdido → a análise volta para a etapa guardada e o negócio ganha a tag. Análise reprovada não é mexida. | antes ou depois do código | API |
| 7 | `twenty_local_secoes.py negociacao` e `analiseJuridica` | Reaplicar **depois do 15, 18 e 19**. Análise: sem "Peças do processo", Risco, Deságio aplicado, Valor líquido estimado, Protocolo, Índice de correção, Honorários destacados, Trânsito/recurso e Retenção IR; "Previsão Alfred" em Precatório e processo; "Data análise" → "Data pré-análise"; "Cálculo atualizado" → "Valor líquido (pré-análise)". Negociação: "Criado por (Bitrix)" e "ID externo" em Identificação. | depois do 15, 18 e 19 | API |
| 16 | `twenty_local_reclassificar_anexos.py` | Anexos migrados "Cálculo"/"Certidão" genéricos → tipo do campo de origem no Bitrix (8.957). | depois do 14, **quando decidirem** | API (dados) |
| 17 | `twenty_local_previsao_alfred.py` | "Previsão Alfred" só com o campo do Alfred: limpa 386 análises que receberam o "Ano pagador pelo ente"; 20 em dúvida não são tocadas. O `migrar.py` já foi corrigido. | **quando decidirem** | API (dados) |

Os planos do 16, 17 e 19 (`backups_twenty/reclassificacao_anexos_bitrix.json`,
`backups_twenty/correcao_previsao_alfred.json` e `backups_twenty/campos_bitrix_extra.json`) foram gerados pelo Victor a partir do backup do
Bitrix e **não vão para o git** (repositório público): pedir o arquivo ao Victor e passar o caminho
como 2º argumento. O 16 e o 17 só alteram o registro se ele ainda estiver com o valor antigo; o 19 só
preenche campo vazio (não sobrescreve) e cria os campos mesmo sem o plano. Os ids dos planos são os do PRD:
em outro ambiente quase nada casa (o `plano` de cada script mostra quantos existem).

**Desfazer das seções (7):** volta ao layout ORIGINAL (backup mais antigo), desfazendo todas as rodadas,
não só a de 07/12. Para desfazer só uma mudança, edite a lista no script e rode `aplicar` de novo.

O documento com todas as melhorias, o porquê de cada uma e as duas rodadas de revisão
está com o Victor (`melhorias_crm_local.html`).

### Rodada de 10/12 (branch `feat/precatur-cartao-campos`)

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 27 | `twenty_local_quickview_negociacao.py` | **Precatório e Análise Jurídica à vista na Negociação.** No topo da coluna da esquerda (acima da lista de campos), dois cartões: "Precatório" (a seta abre os campos dele) e "Análise Jurídica" (a seta abre só Ano orçamentário, Previsão Alfred, Valor líquido (pré-análise), Pendências e Honorários contratuais % e R$). Só exibe, não copia dado. A lista fica na visão "Análise na Negociação" (tipo `FIELDS_WIDGET`, não aparece no seletor de visões) ligada ao bloco por `configuration.viewId`; para mudar, edite `CAMPOS_ANALISE` e rode `desfazer` + `aplicar`. O `desfazer` recusa se o layout mudou na tela depois do `aplicar` (`desfazer forcar` desfaz assim mesmo) e só dá o registro por encerrado se tudo deu certo. Sem o código desta branch, o cartão da análise abre todos os campos (não quebra). | **depois do código** (antes dele, o cartão abre todos os campos) | API |

### Rodada de 13/12 (branch `feat/precatur-honorarios-editavel`)

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 28 | `twenty_local_honorarios_editavel.py` | **Honorários contratuais (R$) editável na tela.** Há contas feitas fora da calculadora, e nelas ninguém conseguia preencher o valor. O campo passa a "editável na tela" com descrição nova; os valores gravados não mudam. Pessoas passam a gravar o campo (módulo `precatur-honorarios`), dentro das permissões da função (hoje só quem edita a Análise); workflows automáticos e agentes de IA continuam barrados; a calculadora segue gravando com a chave de API. Workflow rodado à mão (e o "Testar" do editor), o chat de IA e o MCP com login agem como a pessoa e **gravam**. O Twenty ignorava sem erro a troca de "editável na tela" depois de criado o campo; esta branch inclui `isUIEditable` entre as propriedades editáveis de campo custom (efeito colateral: mandar `isUIEditable` ao editar campo **padrão** passa a dar erro em vez de ser ignorado; a tela não manda). O script troca primeiro só o "editável na tela" e para com `FALHOU`, sem mudar nada, se o servidor ignorar. `desfazer` volta ao estado do backup do 1º `aplicar`; **para reverter o código, rodar o `desfazer` antes** (o código antigo também ignora a volta). | **depois do código** (sem ele, o script para com `FALHOU` sem mudar nada) | API |

### Rodada de 14/12 (branches `feat/precatur-resumo-negociacao` e `feat/precatur-pendencia-comercial`)

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 29 | `twenty_local_resumo_negociacao.py` | **Resumo da Negociação** (pedido do comercial). Etapas `texto` → `campos` → `carga` → `layout` → `regras`: anos da análise viram texto, campos novos e espelhados da análise na Negociação, bloco "Resumo" no topo do card com as outras seções recolhidas, regras da Pré-análise finalizada e da Proposta Enviada (itens `aviso:` só sinalizam). | depois do deploy; `texto` só depois do warehouse aceitar texto | dados + metadados |
| 30 | `twenty_local_pendencia_comercial.py` | **Pendência comercial** e **Precatório / RPV pelo Direito creditório.** Etapas `campos` → `visoes` → `carga`: tag "Pendência comercial" na análise (o jurídico marca e tira) e espelhada na Negociação; a tag nos Kanbans, no Resumo e nas listas "Com pendência comercial"; negócios com a análise em "Direito creditório" passam a ter Precatório / RPV = Direito creditório. O aviso ao closer (bate-papo + sino) é do servidor. | depois do deploy e do #29 (`campos` + `layout`: a etapa `visoes` recusa se faltar o Resumo) | dados + metadados |

### Rodada de 16/12 (branch `feat/precatur-pagamento-espelho`)

| # | Script | O que faz | Quando | Tipo |
|---|---|---|---|---|
| 31 | `twenty_local_pagamento_card.py` | **Card do Pagamento ao cedente com os dados do negócio** (pedido do Financeiro). Etapas `campos` → `titulos` → `carga` → `layout`: campos do Pagamento espelhados da Negociação (nome, CPF/CNPJ, telefone, dados bancários, nº processo, nº precatório, cessionário, previsão, valor atualizado, valor desembolso, valor cedente, dívida do cedente) + "Valor venda" e "Dívida do cedente" (novo na Negociação); título sem o prefixo "Pagamento ao cedente - "; card em seções, com 6 campos escondidos. Valor cedente, Valor desembolso e Dados bancários congelam quando o pagamento é PAGO/CONCILIADO (o Financeiro corrige no pagamento e a correção volta para a negociação, que fica travada); a carga não mexe neles nos pagamentos já pagos. O módulo `precatur-payment-mirror` só liga o espelho e as travas quando TODOS os campos existem. | **antes do deploy** (as 4 etapas); depois do deploy, `plano` deve dar 0 | dados + metadados |

