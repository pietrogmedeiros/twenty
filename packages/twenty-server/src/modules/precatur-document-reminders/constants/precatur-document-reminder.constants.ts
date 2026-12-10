// Cobrança diária de documentos (jurídico, nov/2026; gatilho no aceite desde
// 10/12): começa quando o aceite do negócio vira "Sim" (na análise mais recente
// do negócio, ou quando a análise é criada/ligada a um negócio que já tem o
// aceite) e, enquanto faltar documento exigido para a Due ou para a Análise
// definitiva, cobra o responsável comercial no bate-papo do negócio por 5 dias
// úteis; depois o gestor comercial é avisado uma vez e a cobrança encerra.
// Para quando a análise recebe a decisão final (aprovada, com ressalvas ou
// reprovada). Se o aceite for desmarcado, a cobrança fica parada (campo vazio)
// até o aceite voltar.
// Campos criados por precatur-build/criar-direito-creditorio.mjs
export const PRECATUR_DOCUMENT_REMINDER = {
  analysisObjectName: 'analiseJuridica',
  stageFieldName: 'status',
  dealObjectName: 'negociacao',
  acceptanceFieldName: 'aceite',
  stopStages: ['APROVADO', 'COM_RESSALVAS', 'REPROVADO'] as readonly string[],
  // Negócio perdido no comercial: a análise fica parada nesta etapa e a
  // cobrança também (sem mensagem); volta quando o negócio é recuperado
  pausedStages: ['PERDIDO_COMERCIAL'] as readonly string[],
  // Etapas cujas regras definem os documentos cobrados do comercial: o
  // documento pessoal vale para a Due e o processo do precatório para a Análise
  // definitiva. O que o jurídico mesmo produz (espelho fiscal) não é cobrado.
  ruleStages: [
    {
      stage: 'DUE',
      label: 'a Due',
      fallbackItems: ['documento:DOCUMENTO_PESSOAL'],
    },
    {
      stage: 'ANALISE_DEFINITIVA',
      label: 'a Análise definitiva',
      fallbackItems: ['documento:PROCESSO_PRECATORIO'],
    },
  ] as readonly {
    stage: string;
    label: string;
    fallbackItems: readonly string[];
  }[],
  ignoredRuleItems: [
    'documento:ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA',
  ] as readonly string[],
  maxReminders: 5,
  // Gestor comercial avisado no fim (Configurações → Regras de etapa)
  settingsObjectName: 'configuracaoPrecatur',
  managerSettingKey: 'COBRANCA_DOCUMENTOS_GESTOR',
  fields: {
    status: 'cobrancaDocumentos',
    sentCount: 'cobrancaDocumentosEnviadas',
    lastSentOn: 'cobrancaDocumentosUltimaEm',
  },
  status: {
    active: 'COBRANDO',
    resolved: 'RESOLVIDA',
    escalated: 'ESCALADA',
    closed: 'ENCERRADA',
  },
  // 9h de Brasília, segunda a sexta (feriados não são considerados)
  cronPattern: '0 12 * * 1-5',
} as const;
