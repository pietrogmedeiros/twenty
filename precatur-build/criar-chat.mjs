// Provisiona o chat interno por registro (estilo bate-papo do Bitrix) num workspace.
// Uso: TWENTY_API_KEY=<jwt> node criar-chat.mjs [http://localhost:3000] [objeto1,objeto2,...]
//   - objetos padrão: negociacao,precatorio,analiseJuridica,processoAdministrativo,pagamento,acompanhamentoPosCompra,direitoCreditorio,
//     oportunidadeSalvador (Filial Salvador)
//     (os que não existirem no workspace são pulados)
// Idempotente: pode rodar de novo sem duplicar objetos, campos, permissões ou abas.
//
// O que faz:
//   1. Cria os objetos custom `mensagemChat` (mensagens), `leituraChat` (quem leu até quando)
//      `notificacao` (o sino: menção, resposta, tarefa e card atribuído) e a conversa direta
//      (`conversaDireta` + `mensagemDireta`, entre duas pessoas)
//   2. Libera leitura/escrita no chat para todas as roles que não editam tudo; no sino
//      (`notificacao`) NEGA tudo: a tela lê pela consulta própria precaturNotifications,
//      que só devolve as da pessoa logada, e sem leitura no objeto o tempo real, a busca
//      e as relações do Twenty não mostram notificação de ninguém
//      (as roles por setor só editam o próprio objeto; sem isso ninguém consegue mandar mensagem)
//      e soma as flags UPLOAD_FILE/DOWNLOAD_FILE (sem elas não dá para anexar arquivo)
//   2b. Tira "Mensagens de chat"/"Leituras de chat" do menu lateral
//   3. Adiciona a aba "Chat" (widget CHAT, tela cheia) na página de registro dos objetos alvo
// Exige a imagem com o tipo de widget CHAT (branch feat/precatur-chat).
//
// --so-campos: só cria os campos que faltam nos objetos que já existem (ex.:
//   campo novo de uma versão nova do chat). Não cria objeto nem mexe em
//   permissões, menu ou abas. Ex.: node criar-chat.mjs https://crm... --so-campos
// Nos dois modos, campo que já existe com o mesmo nome e outro tipo é
// avisado (e conta como falha), sem alterar nada.

const ONLY_FIELDS = process.argv.includes('--so-campos');
const POSITIONAL_ARGS = process.argv
  .slice(2)
  .filter((argument) => !argument.startsWith('--'));
const BASE_URL = POSITIONAL_ARGS[0] ?? 'http://localhost:3000';
const ENDPOINT = `${BASE_URL}/metadata`;
const API_KEY = process.env.TWENTY_API_KEY;
const TARGET_OBJECTS = (
  POSITIONAL_ARGS[1] ??
  'negociacao,precatorio,analiseJuridica,processoAdministrativo,pagamento,acompanhamentoPosCompra,direitoCreditorio,oportunidadeSalvador'
)
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);

const CHAT_TAB_TITLE = 'Chat';
const FILE_PERMISSION_FLAGS = ['UPLOAD_FILE', 'DOWNLOAD_FILE'];

const OBJECTS = [
  {
    object: {
      nameSingular: 'mensagemChat',
      namePlural: 'mensagensChat',
      labelSingular: 'Mensagem de chat',
      labelPlural: 'Mensagens de chat',
      icon: 'IconMessageCircle',
      description: 'Mensagens do chat interno por registro (Precatur).',
    },
    fields: [
      ['body', 'Mensagem', 'TEXT'],
      ['targetObjectNameSingular', 'Objeto do registro', 'TEXT'],
      ['targetRecordId', 'ID do registro', 'UUID'],
      ['targetRecordLabel', 'Registro', 'TEXT'],
      ['mentionedWorkspaceMemberIds', 'Mencionados', 'RAW_JSON'],
      ['attachmentIds', 'Anexos', 'RAW_JSON'],
      ['editedAt', 'Editada em', 'DATE_TIME'],
      // Texto de antes de cada edição (só o servidor grava; "editada" mostra)
      ['versoesAnteriores', 'Versões anteriores', 'RAW_JSON'],
      // Responder / encaminhar: o navegador manda só o id da original; o
      // trecho citado e a origem são montados pelo servidor
      ['respondeMensagemId', 'Responde à mensagem', 'UUID'],
      ['respondeTrecho', 'Trecho respondido', 'RAW_JSON'],
      ['encaminhadaDeMensagemId', 'Encaminhada da mensagem', 'UUID'],
      ['encaminhadaDe', 'Encaminhada de', 'RAW_JSON'],
      // Reações ({ "👍": [idDoMembro, ...] }): só o servidor grava, pela
      // mutation togglePrecaturChatReaction
      ['reacoes', 'Reações', 'RAW_JSON'],
    ],
  },
  {
    object: {
      nameSingular: 'leituraChat',
      namePlural: 'leiturasChat',
      labelSingular: 'Leitura de chat',
      labelPlural: 'Leituras de chat',
      icon: 'IconChecks',
      description: 'Até quando cada membro leu o chat de cada registro (Precatur).',
    },
    fields: [
      ['workspaceMemberId', 'Membro', 'UUID'],
      ['targetObjectNameSingular', 'Objeto do registro', 'TEXT'],
      ['targetRecordId', 'ID do registro', 'UUID'],
      ['lastReadAt', 'Lido até', 'DATE_TIME'],
    ],
  },
  {
    // O sino. Só o servidor cria; cada pessoa só lê e marca como lidas as
    // próprias (travas em precatur-notifications/query-hooks)
    object: {
      nameSingular: 'notificacao',
      namePlural: 'notificacoes',
      labelSingular: 'Notificação',
      labelPlural: 'Notificações',
      icon: 'IconBell',
      description: 'Notificações do sino de cada pessoa (Precatur).',
    },
    fields: [
      ['destinatarioId', 'Destinatário', 'UUID'],
      ['tipo', 'Tipo', 'TEXT'],
      ['texto', 'Texto', 'TEXT'],
      // "link" é nome reservado no Twenty
      ['caminho', 'Link', 'TEXT'],
      ['objeto', 'Objeto do registro', 'TEXT'],
      ['registroId', 'ID do registro', 'UUID'],
      ['autorNome', 'Quem gerou', 'TEXT'],
      ['lidaEm', 'Lida em', 'DATE_TIME'],
      // Evita repetir o mesmo aviso (ex.: prazo da mesma tarefa)
      ['chave', 'Chave', 'TEXT'],
    ],
  },
  {
    // Conversa direta entre duas pessoas. Sem acesso para nenhum perfil: a
    // tela usa as consultas precaturDirect* (só os dois participantes)
    object: {
      nameSingular: 'conversaDireta',
      namePlural: 'conversasDiretas',
      labelSingular: 'Conversa direta',
      labelPlural: 'Conversas diretas',
      icon: 'IconMessages',
      description: 'Conversas diretas entre duas pessoas (Precatur).',
    },
    fields: [
      ['membroAId', 'Pessoa A', 'UUID'],
      ['membroBId', 'Pessoa B', 'UUID'],
      ['ultimaMensagemEm', 'Última mensagem em', 'DATE_TIME'],
      ['ultimaMensagemTexto', 'Última mensagem', 'TEXT'],
      ['ultimaMensagemAutorId', 'Autor da última mensagem', 'UUID'],
      ['lidoAteA', 'Pessoa A leu até', 'DATE_TIME'],
      ['lidoAteB', 'Pessoa B leu até', 'DATE_TIME'],
    ],
  },
  {
    object: {
      nameSingular: 'mensagemDireta',
      namePlural: 'mensagensDiretas',
      labelSingular: 'Mensagem direta',
      labelPlural: 'Mensagens diretas',
      icon: 'IconMessage',
      description: 'Mensagens das conversas diretas (Precatur).',
    },
    fields: [
      ['conversaDiretaId', 'Conversa', 'UUID'],
      ['autorId', 'Autor', 'UUID'],
      ['body', 'Mensagem', 'TEXT'],
      ['respondeTrecho', 'Trecho respondido', 'RAW_JSON'],
      // Reações: só o servidor grava (togglePrecaturDirectReaction)
      ['reacoes', 'Reações', 'RAW_JSON'],
    ],
  },
];

async function gql(query, variables) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  return body.data;
}

const OBJECTS_QUERY = `query {
  objects(paging: { first: 200 }) {
    edges { node {
      id
      nameSingular
      fields(paging: { first: 500 }) { edges { node { name type } } }
    } }
  }
}`;

const loadObjects = async () =>
  (await gql(OBJECTS_QUERY)).objects.edges.map((edge) => ({
    id: edge.node.id,
    nameSingular: edge.node.nameSingular,
    fieldNames: new Set(edge.node.fields.edges.map((field) => field.node.name)),
    fieldTypes: new Map(
      edge.node.fields.edges.map((field) => [field.node.name, field.node.type]),
    ),
  }));

if (!API_KEY) {
  console.error('Defina TWENTY_API_KEY');
  process.exit(1);
}

const log = { criados: [], pulados: [], falhos: [] };

// ─── 1. Objetos e campos ────────────────────────────────────────────────────
let objects = await loadObjects();

for (const spec of OBJECTS) {
  let existing = objects.find((o) => o.nameSingular === spec.object.nameSingular);

  if (!existing && ONLY_FIELDS) {
    log.falhos.push(
      `objeto ${spec.object.nameSingular} não existe: rode sem --so-campos para criar`,
    );
    continue;
  }

  if (!existing) {
    try {
      await gql(
        `mutation($object: CreateObjectInput!) {
          createOneObject(input: { object: $object }) { id nameSingular }
        }`,
        { object: spec.object },
      );
      log.criados.push(`objeto ${spec.object.nameSingular}`);
      objects = await loadObjects();
      existing = objects.find((o) => o.nameSingular === spec.object.nameSingular);
    } catch (error) {
      log.falhos.push(`objeto ${spec.object.nameSingular}: ${error.message}`);
      continue;
    }
  } else {
    log.pulados.push(`objeto ${spec.object.nameSingular} (já existe)`);
  }

  for (const [name, label, type] of spec.fields) {
    if (existing.fieldNames.has(name)) {
      const existingType = existing.fieldTypes?.get(name);

      if (existingType !== undefined && existingType !== type) {
        log.falhos.push(
          `${spec.object.nameSingular}.${name} já existe com o tipo ${existingType} (esperado ${type}): confira antes de usar`,
        );
      } else {
        log.pulados.push(`${spec.object.nameSingular}.${name} (já existe)`);
      }
      continue;
    }
    try {
      await gql(
        `mutation($field: CreateFieldInput!) {
          createOneField(input: { field: $field }) { id name }
        }`,
        {
          field: {
            objectMetadataId: existing.id,
            name,
            label,
            type,
            isNullable: true,
          },
        },
      );
      existing.fieldNames.add(name);
      log.criados.push(`${spec.object.nameSingular}.${name} (${type})`);
    } catch (error) {
      log.falhos.push(`${spec.object.nameSingular}.${name}: ${error.message}`);
    }
  }
}

const printSummary = () => {
  console.log('\n════ RESUMO ════');
  console.log(`Criados: ${log.criados.length}`);
  log.criados.forEach((item) => console.log('  ✔ ' + item));
  console.log(`Pulados: ${log.pulados.length}`);
  log.pulados.forEach((item) => console.log('  ≈ ' + item));
  console.log(`Falhos: ${log.falhos.length}`);
  log.falhos.forEach((item) => console.log('  ✘ ' + item));
};

if (ONLY_FIELDS) {
  console.log('Modo --so-campos: permissões, menu e abas não foram tocados.');
  printSummary();
  process.exit(log.falhos.length ? 2 : 0);
}

// ─── 2. Permissões: roles por setor precisam escrever no chat ──────────────
const chatObjectIds = OBJECTS.map(
  (spec) => objects.find((o) => o.nameSingular === spec.object.nameSingular)?.id,
).filter(Boolean);
// Objetos pessoais: nenhum perfil tem acesso (a tela usa consultas próprias)
const PRIVATE_OBJECT_NAMES = ['notificacao', 'conversaDireta', 'mensagemDireta'];
const privateObjectIds = PRIVATE_OBJECT_NAMES.map(
  (name) => objects.find((o) => o.nameSingular === name)?.id,
).filter(Boolean);
const grantedObjectIds = chatObjectIds.filter(
  (id) => !privateObjectIds.includes(id),
);

// Fora da busca geral (Ctrl+K): sem leitura no objeto, a busca daria erro
for (const objectId of privateObjectIds) {
  const name = objects.find((o) => o.id === objectId)?.nameSingular;
  try {
    await gql(
      `mutation($input: UpdateOneObjectInput!) {
        updateOneObject(input: $input) { id isSearchable }
      }`,
      { input: { id: objectId, update: { isSearchable: false } } },
    );
    log.criados.push(`${name} fora da busca (isSearchable=false)`);
  } catch (error) {
    log.falhos.push(`${name} fora da busca: ${error.message}`);
  }
}

try {
  const { getRoles } = await gql(`query {
    getRoles {
      id label canUpdateAllObjectRecords canReadAllObjectRecords canUpdateAllSettings
      permissionFlags { flag }
      objectPermissions {
        objectMetadataId canReadObjectRecords canUpdateObjectRecords
        canSoftDeleteObjectRecords canDestroyObjectRecords
      }
    }
  }`);

  for (const role of getRoles) {
    if (role.canUpdateAllObjectRecords) {
      log.pulados.push(`role ${role.label} (já edita tudo)`);
      continue;
    }
    // upsertObjectPermissions SUBSTITUI a lista inteira da role (apaga o que não
    // vier no input), então reenvia as permissões atuais junto com as do chat
    const kept = (role.objectPermissions ?? [])
      .filter((permission) => !chatObjectIds.includes(permission.objectMetadataId))
      .map(({ objectMetadataId, canReadObjectRecords, canUpdateObjectRecords, canSoftDeleteObjectRecords, canDestroyObjectRecords }) => ({
        objectMetadataId,
        canReadObjectRecords,
        canUpdateObjectRecords,
        canSoftDeleteObjectRecords,
        canDestroyObjectRecords,
      }));
    try {
      await gql(
        `mutation($input: UpsertObjectPermissionsInput!) {
          upsertObjectPermissions(upsertObjectPermissionsInput: $input) { objectMetadataId }
        }`,
        {
          input: {
            roleId: role.id,
            objectPermissions: [
              ...kept,
              ...grantedObjectIds.map((objectMetadataId) => ({
                objectMetadataId,
                canReadObjectRecords: true,
                canUpdateObjectRecords: true,
                canSoftDeleteObjectRecords: true,
                canDestroyObjectRecords: false,
              })),
              ...privateObjectIds.map((objectMetadataId) => ({
                objectMetadataId,
                canReadObjectRecords: false,
                canUpdateObjectRecords: false,
                canSoftDeleteObjectRecords: false,
                canDestroyObjectRecords: false,
              })),
            ],
          },
        },
      );
      log.criados.push(`permissão de chat na role ${role.label}`);
    } catch (error) {
      log.falhos.push(`permissão na role ${role.label}: ${error.message}`);
    }

    // Anexar arquivo no chat (e na aba Arquivos) exige as flags de upload/download.
    // O upsert substitui a lista inteira, então soma às flags que a role já tem.
    if (role.canUpdateAllSettings) {
      continue;
    }
    const currentFlags = (role.permissionFlags ?? []).map((item) => item.flag);
    const missingFlags = FILE_PERMISSION_FLAGS.filter(
      (flag) => !currentFlags.includes(flag),
    );
    if (missingFlags.length === 0) {
      log.pulados.push(`arquivos na role ${role.label} (já tem upload/download)`);
      continue;
    }
    try {
      await gql(
        `mutation($input: UpsertPermissionFlagsInput!) {
          upsertPermissionFlags(upsertPermissionFlagsInput: $input) { flag }
        }`,
        {
          input: {
            roleId: role.id,
            permissionFlagKeys: [...currentFlags, ...missingFlags],
          },
        },
      );
      log.criados.push(`upload/download de arquivos na role ${role.label}`);
    } catch (error) {
      log.falhos.push(`arquivos na role ${role.label}: ${error.message}`);
    }
  }
} catch (error) {
  log.falhos.push(`listar roles: ${error.message}`);
}

// ─── 2b. Tirar os objetos técnicos do menu lateral ─────────────────────────
// Mensagens e leituras são lidas pela aba Chat e pela caixa "Bate-papos";
// como lista crua na barra lateral só confundem.
try {
  const { navigationMenuItems } = await gql(`query {
    navigationMenuItems { id type targetObjectMetadataId }
  }`);

  for (const item of navigationMenuItems) {
    if (item.type !== 'OBJECT' || !chatObjectIds.includes(item.targetObjectMetadataId)) {
      continue;
    }
    await gql(
      `mutation($id: UUID!) { deleteNavigationMenuItem(id: $id) { id } }`,
      { id: item.id },
    );
    log.criados.push(`removido do menu lateral: item ${item.id}`);
  }
} catch (error) {
  log.falhos.push(`esconder objetos do menu: ${error.message}`);
}

// ─── 3. Aba "Chat" na página de registro (só o chat; o sino fica no menu) ──
for (const objectName of TARGET_OBJECTS) {
  const target = objects.find((o) => o.nameSingular === objectName);
  if (!target) {
    log.pulados.push(`aba Chat em ${objectName} (objeto não existe neste workspace)`);
    continue;
  }

  try {
    const { getPageLayouts } = await gql(
      `query($objectMetadataId: String) {
        getPageLayouts(objectMetadataId: $objectMetadataId, pageLayoutType: RECORD_PAGE) {
          id
          tabs { id title position widgets { id type } }
        }
      }`,
      { objectMetadataId: target.id },
    );

    const pageLayout = getPageLayouts[0];
    if (!pageLayout) {
      log.falhos.push(`aba Chat em ${objectName}: objeto sem layout de página`);
      continue;
    }

    const alreadyHasChat = pageLayout.tabs.some((tab) =>
      tab.widgets.some((widget) => widget.type === 'CHAT'),
    );
    if (alreadyHasChat) {
      log.pulados.push(`aba Chat em ${objectName} (já existe)`);
      continue;
    }

    // Reaproveita uma aba "Chat" vazia (ex.: sobra de uma rodada em que o
    // widget falhou) em vez de criar outra
    const emptyChatTab = pageLayout.tabs.find(
      (tab) => tab.title === CHAT_TAB_TITLE && tab.widgets.length === 0,
    );

    let chatTabId = emptyChatTab?.id;

    if (!chatTabId) {
      // Logo depois da primeira aba (normalmente "Home"), como no Bitrix
      const positions = pageLayout.tabs
        .map((tab) => tab.position)
        .sort((a, b) => a - b);
      const position =
        positions.length > 1 ? (positions[0] + positions[1]) / 2 : (positions[0] ?? 0) + 1;

      const { createPageLayoutTab } = await gql(
        `mutation($input: CreatePageLayoutTabInput!) {
          createPageLayoutTab(input: $input) { id }
        }`,
        {
          input: {
            title: CHAT_TAB_TITLE,
            pageLayoutId: pageLayout.id,
            position,
            layoutMode: 'VERTICAL_LIST',
          },
        },
      );
      chatTabId = createPageLayoutTab.id;
    }

    await gql(
      `mutation($input: CreatePageLayoutWidgetInput!) {
        createPageLayoutWidget(input: $input) { id }
      }`,
      {
        input: {
          pageLayoutTabId: chatTabId,
          title: CHAT_TAB_TITLE,
          type: 'CHAT',
          gridPosition: { row: 0, column: 0, rowSpan: 12, columnSpan: 12 },
          position: { layoutMode: 'VERTICAL_LIST', index: 0 },
          configuration: { configurationType: 'CHAT' },
        },
      },
    );
    log.criados.push(`aba Chat em ${objectName}`);
  } catch (error) {
    log.falhos.push(`aba Chat em ${objectName}: ${error.message}`);
  }
}

printSummary();
process.exit(log.falhos.length ? 2 : 0);
