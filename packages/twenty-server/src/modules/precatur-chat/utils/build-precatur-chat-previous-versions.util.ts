export type PrecaturChatPreviousVersion = {
  body: string | null;
  // Quando esse texto foi escrito: envio (original) ou edição anterior
  writtenAt: string;
};

export type PrecaturChatVersionedMessage = {
  body?: string | null;
  createdAt?: string | Date | null;
  editedAt?: string | Date | null;
  versoesAnteriores?: unknown;
};

const toIsoString = (value: string | Date | null | undefined) =>
  value === null || value === undefined
    ? new Date(0).toISOString()
    : new Date(value).toISOString();

// Lista de versões depois de uma edição: as que já existiam + o texto que está
// sendo substituído, com a hora em que ele tinha sido escrito
export const buildPrecaturChatPreviousVersions = (
  message: PrecaturChatVersionedMessage,
): PrecaturChatPreviousVersion[] => {
  const existingVersions = Array.isArray(message.versoesAnteriores)
    ? (message.versoesAnteriores as PrecaturChatPreviousVersion[])
    : [];

  return [
    ...existingVersions,
    {
      body: message.body ?? null,
      writtenAt: toIsoString(message.editedAt ?? message.createdAt),
    },
  ];
};
