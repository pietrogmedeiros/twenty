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
| 15 | `twenty_local_honorarios.py` | Cria `honorariosContratuaisValor` ("Honorários contratuais (R$)", não editável na tela; **preenchido pela pré-análise**, que grava com chave de API — pessoas não gravam) e desativa o antigo `calculoHonorarios` (vazio). Não é calculado no CRM: o "Cálculo atualizado" já é o líquido. | antes do código | API |
| 18 | `twenty_local_analise_ajustes_0712.py` | Regra "Pré-análise finalizada" passa a exigir só o valor líquido (deságio é do Comercial); "Risco" sai do cartão do "Kanban Jurídico por Status"; desativa "Valor líquido estimado" (vazio; duplicava o líquido). | antes do 7 | API |
| 19 | `twenty_local_campos_bitrix_extra.py` | Campo "ID externo (Callix/WhatsApp)" na Negociação, preenchido pelo backup do Bitrix (plano `backups_twenty/campos_bitrix_extra.json`, fora do git; os negócios de dezembro vêm no `campos_bitrix_extra_complemento_dez.json`, rodar com o caminho como 2º argumento). Vai um por chamada (~30 min). Desativa o "Criado por (Bitrix)" se existir: no Bitrix ele mostra a conta da integração, não quem trouxe o lead. | antes do 7 | API (dados) |
| 22 | `twenty_local_origem_lead.py` | "Origem do lead" = **quem** trouxe (lista de nomes, inclusive quem já saiu) e "Canal/origem" → "Canal" (**por onde** veio). Os nomes e o histórico vêm do plano `backups_twenty/origem_lead_historico.json` (fora do git): SDR da Callix pelo warehouse e pessoa da casa no texto de origem do Bitrix, inclusive o closer que recebeu lead de marketing/evento (2.545 negócios; 93 ambíguos ficam vazios, listados em `duvidas`). As integrações preenchem daqui para frente; a da Callix grava a SDR. | antes do 7 | API (dados) |
| 20 | `twenty_local_regras_0712.py` | Negociação → Jurídico deixa de exigir o Nº do precatório; Análise → Due passa a exigir Documento pessoal **e Processo do precatório** (o Aceite usa essa regra, então também passa a exigir o processo). | depois do código | API |
| 21 | `twenty_local_campos_desativados_0712.py` | Desativa `negociacao.resposta` ("3. Resposta", sobra do Bitrix, vazio). Rodar antes do 7 (seções). | antes do 7 | API |
| 23 | (feito direto no PRD em 08/12) | **Motivo da perda à vista e obrigatório.** Seção "Perda" (`motivoPerda`, `detalhePerda`) logo abaixo do Resumo — antes ficavam no grupo oculto e quem marcava Perdido não tinha onde preencher; já está no `twenty_local_secoes.py`, então rodar o 7 de novo mantém a seção. Regra `regrasEtapa` "Negociação → Perdido" exige `motivoPerda` (a Perda automática do n8n e a Iara já mandam o motivo na mesma gravação). Em outro ambiente: criar a mesma regra pela API REST `/rest/regrasEtapa`. | já aplicado no PRD | API |
| 7 | `twenty_local_secoes.py negociacao` e `analiseJuridica` | Reaplicar **depois do 15, 18, 19 e 22**. Análise: sem "Peças do processo", Risco, Deságio aplicado, Valor líquido estimado, Protocolo, Índice de correção, Honorários destacados, Trânsito/recurso e Retenção IR; "Previsão Alfred" em Precatório e processo; "Data análise" → "Data pré-análise"; "Cálculo atualizado" → "Valor líquido (pré-análise)". Negociação: "Canal", "Origem do lead" e "ID externo" em Identificação. | depois do 15, 18, 19 e 22 | API |
| 16 | `twenty_local_reclassificar_anexos.py` | Anexos migrados "Cálculo"/"Certidão" genéricos → tipo do campo de origem no Bitrix (8.957). | depois do 14, **quando decidirem** | API (dados) |
| 17 | `twenty_local_previsao_alfred.py` | "Previsão Alfred" só com o campo do Alfred: limpa 386 análises que receberam o "Ano pagador pelo ente"; 20 em dúvida não são tocadas. Os negócios de dezembro vêm no `correcao_previsao_alfred_complemento_dez.json` (8: 7 limpam, 1 recebe o ano do Alfred). O `migrar.py` já foi corrigido. | **quando decidirem** | API (dados) |

Os planos do 16, 17 e 19 (`backups_twenty/reclassificacao_anexos_bitrix.json`,
`backups_twenty/correcao_previsao_alfred.json` e `backups_twenty/campos_bitrix_extra.json`) foram gerados pelo Victor a partir do backup do
Bitrix e **não vão para o git** (repositório público): pedir o arquivo ao Victor e passar o caminho
como 2º argumento. O 16 e o 17 só alteram o registro se ele ainda estiver com o valor antigo; o 19 só
preenche campo vazio (não sobrescreve) e cria o campo mesmo sem o plano. Os ids dos planos são os do PRD:
em outro ambiente quase nada casa (o `plano` de cada script mostra quantos existem).

**Desfazer das seções (7):** volta ao layout ORIGINAL (backup mais antigo), desfazendo todas as rodadas,
não só a de 07/12. Para desfazer só uma mudança, edite a lista no script e rode `aplicar` de novo.

O documento com todas as melhorias, o porquê de cada uma e as duas rodadas de revisão
está com o Victor (`melhorias_crm_local.html`).
