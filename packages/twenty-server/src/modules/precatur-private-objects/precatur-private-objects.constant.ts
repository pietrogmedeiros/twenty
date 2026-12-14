// Precatur: objetos pessoais (o sino e a conversa direta). Nenhum perfil de
// usuário tem acesso a eles; a tela usa consultas próprias que só devolvem o
// que é de quem está logado. Ficam fora da busca e não geram histórico
// (timeline), onde o texto apareceria para qualquer um.
export const PRECATUR_PRIVATE_OBJECT_NAMES: readonly string[] = [
  'notificacao',
  'conversaDireta',
  'mensagemDireta',
];

// Conversa direta, além disso, não sai em tempo real nem em webhooks/gatilhos
// (um webhook "tudo que foi criado" mandaria a conversa para fora)
export const PRECATUR_DIRECT_CHAT_OBJECT_NAMES: readonly string[] = [
  'conversaDireta',
  'mensagemDireta',
];
