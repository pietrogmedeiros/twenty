// Precatur: o sino (central de notificações, estilo Bitrix). Objeto criado
// por precatur-build/criar-chat.mjs; workspace sem ele não gera nada.
export const PRECATUR_NOTIFICATION_OBJECT_NAME = 'notificacao';
export const PRECATUR_NOTIFICATION_RECIPIENT_FIELD_NAME = 'destinatarioId';
export const PRECATUR_NOTIFICATION_READ_AT_FIELD_NAME = 'lidaEm';

export const PRECATUR_NOTIFICATION_TYPE = {
  MENTION: 'MENCAO',
  REPLY: 'RESPOSTA',
  TASK_ASSIGNED: 'TAREFA_ATRIBUIDA',
  TASK_DUE_SOON: 'TAREFA_PRAZO',
  TASK_OVERDUE: 'TAREFA_ATRASADA',
  RECORD_ASSIGNED: 'CARD_ATRIBUIDO',
} as const;

export type PrecaturNotificationType =
  (typeof PRECATUR_NOTIFICATION_TYPE)[keyof typeof PRECATUR_NOTIFICATION_TYPE];

// Card atribuído: quem passa a ser o responsável recebe o aviso. O advogado do
// negócio (advogadoJuridico) é espelho do da análise, por isso só a análise.
export const PRECATUR_NOTIFICATION_RECORD_OWNER_FIELDS: Record<
  string,
  { ownerFieldName: string; title: string }
> = {
  negociacao: {
    ownerFieldName: 'responsavelComercialId',
    title: 'Negócio atribuído a você',
  },
  analiseJuridica: {
    ownerFieldName: 'advogadoResponsavelId',
    title: 'Análise jurídica atribuída a você',
  },
};

// Prazo de tarefa: a rotina olha a cada 15 min. Avisa uma vez quando falta
// menos de 24 h e outra quando vence. Tarefa vencida há mais de 24 h não gera
// aviso (senão as tarefas antigas da migração encheriam o sino).
export const PRECATUR_NOTIFICATION_TASK_CRON_PATTERN = '*/15 * * * *';
export const PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS = 24 * 60 * 60 * 1000;
export const PRECATUR_NOTIFICATION_TASK_DONE_STATUS = 'DONE';

// Tarefa criada já vencendo (ex.: "Ligar para o cliente" do follow-up, prazo
// = agora): o aviso de tarefa nova basta, sem "vence em breve"/"atrasada"
export const PRECATUR_NOTIFICATION_TASK_CREATED_DUE_GRACE_IN_MS =
  60 * 60 * 1000;

// O sino mostra as mais recentes; o contador conta todas as não lidas
export const PRECATUR_NOTIFICATION_LIST_LIMIT = 50;

// Limpeza na rotina: lidas somem depois de 90 dias, qualquer uma depois de 180
export const PRECATUR_NOTIFICATION_READ_RETENTION_IN_MS =
  90 * 24 * 60 * 60 * 1000;
export const PRECATUR_NOTIFICATION_RETENTION_IN_MS = 180 * 24 * 60 * 60 * 1000;

export const PRECATUR_NOTIFICATION_TITLE_MAX_LENGTH = 200;
export const PRECATUR_NOTIFICATION_PREVIEW_MAX_LENGTH = 160;

export const PRECATUR_NOTIFICATION_TIME_ZONE = 'America/Sao_Paulo';
