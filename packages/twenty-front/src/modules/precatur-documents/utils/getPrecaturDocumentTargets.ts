import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import { isDefined } from 'twenty-shared/utils';

const { analysisObjectName, dealObjectName, folderObjectName } =
  PRECATUR_DOCUMENT_FOLDER;

// Negociação, Análise e o próprio Precatório: tudo o que a aba mostra já é um
// dos lugares que o servidor conta para a análise
const CASE_ROOT_OBJECT_NAMES: string[] = [
  analysisObjectName,
  dealObjectName,
  folderObjectName,
];

// Onde a aba Arquivos grava, de onde lê e o que conta para as regras.
// Lê da pasta do precatório do card, do próprio card e dos lugares ligados ao
// caso (linkedTargets): a análise, a pasta do precatório dela, a negociação e a
// pasta do precatório dela — os mesmos lugares que o servidor conta para a
// análise (getDocumentTypesForAnalyses). Só entra o que o anexo consegue
// apontar (canAttachTo), sem repetir.
// Na Negociação, Análise e Precatório grava na pasta do card (ou no próprio
// card, sem pasta) e tudo o que aparece conta.
// Nos demais (Direito creditório, Pós-compra, Pagamento...) o servidor não olha
// o próprio card: grava num lugar que ele conta (pasta do caso, depois a
// negociação, depois a análise) e só cai no próprio card sem nenhum deles.
// countedTargets = onde o anexo precisa estar para valer na regra (null = tudo
// o que aparece vale).
export const getPrecaturDocumentTargets = ({
  targetRecord,
  folderId,
  linkedTargets,
  canAttachTo,
}: {
  targetRecord: ActivityTargetableObject;
  folderId: string | null;
  linkedTargets: ActivityTargetableObject[];
  canAttachTo: (objectNameSingular: string) => boolean;
}) => {
  const folderTarget: ActivityTargetableObject | null =
    isDefined(folderId) && canAttachTo(folderObjectName)
      ? {
          id: folderId,
          targetObjectNameSingular: folderObjectName,
        }
      : null;

  const attachableLinkedTargets = linkedTargets.filter((linkedTarget) =>
    canAttachTo(linkedTarget.targetObjectNameSingular),
  );

  const displayTargets: ActivityTargetableObject[] = [];

  for (const target of [
    ...(isDefined(folderTarget) ? [folderTarget] : []),
    targetRecord,
    ...attachableLinkedTargets,
  ]) {
    if (!displayTargets.some((displayed) => displayed.id === target.id)) {
      displayTargets.push(target);
    }
  }

  const isCaseRoot = CASE_ROOT_OBJECT_NAMES.includes(
    targetRecord.targetObjectNameSingular,
  );

  // Sem análise ligada não há regra de documento a conferir: fica como antes
  if (isCaseRoot || attachableLinkedTargets.length === 0) {
    return {
      uploadTarget: folderTarget ?? targetRecord,
      displayTargets,
      countedTargets: null,
    };
  }

  const isCounted = (target: ActivityTargetableObject) =>
    attachableLinkedTargets.some((counted) => counted.id === target.id);

  const findCounted = (objectNameSingular: string) =>
    attachableLinkedTargets.find(
      (counted) => counted.targetObjectNameSingular === objectNameSingular,
    );

  const uploadTarget =
    (isDefined(folderTarget) && isCounted(folderTarget)
      ? folderTarget
      : undefined) ??
    findCounted(folderObjectName) ??
    findCounted(dealObjectName) ??
    findCounted(analysisObjectName) ??
    folderTarget ??
    targetRecord;

  return {
    uploadTarget,
    displayTargets,
    countedTargets: attachableLinkedTargets,
  };
};
