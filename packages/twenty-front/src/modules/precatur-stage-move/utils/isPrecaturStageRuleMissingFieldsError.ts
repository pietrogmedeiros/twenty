// Recusa da regra de etapa por campos obrigatórios
// (precatur-stage-rule-validator.service.ts). As outras travas (jurídico,
// aprovação, trava bancária...) têm outra mensagem e seguem com o balão.
const INTERNAL_MESSAGE_PREFIX = 'Missing required fields for stage ';
const USER_FRIENDLY_MESSAGE_PATTERN = /^Para mover para ".*", falta: /;

const getMessages = (error: unknown): string[] => {
  if (typeof error !== 'object' || error === null) {
    return [];
  }

  const { message, errors } = error as { message?: unknown; errors?: unknown };

  const nestedMessages = Array.isArray(errors)
    ? errors.flatMap((nestedError) => {
        if (typeof nestedError !== 'object' || nestedError === null) {
          return [];
        }

        const { message: nestedMessage, extensions } = nestedError as {
          message?: unknown;
          extensions?: { userFriendlyMessage?: unknown };
        };
        // A mensagem amigável vem em texto ou como descritor do lingui
        const userFriendlyMessage = extensions?.userFriendlyMessage;
        const userFriendlyText =
          typeof userFriendlyMessage === 'object' &&
          userFriendlyMessage !== null
            ? (userFriendlyMessage as { message?: unknown }).message
            : userFriendlyMessage;

        return [nestedMessage, userFriendlyText].filter(
          (value): value is string => typeof value === 'string',
        );
      })
    : [];

  return [...(typeof message === 'string' ? [message] : []), ...nestedMessages];
};

export const isPrecaturStageRuleMissingFieldsError = (error: unknown) =>
  getMessages(error).some(
    (message) =>
      message.includes(INTERNAL_MESSAGE_PREFIX) ||
      USER_FRIENDLY_MESSAGE_PATTERN.test(message),
  );
