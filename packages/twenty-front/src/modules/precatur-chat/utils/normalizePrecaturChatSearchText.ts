// Busca sem acento e sem maiúscula ("joão" acha "JOAO")
export const normalizePrecaturChatSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
