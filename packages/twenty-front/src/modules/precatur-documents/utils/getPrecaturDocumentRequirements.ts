import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import {
  getPrecaturStagesAhead,
  type PrecaturStageOption,
} from '@/precatur-stage-rules/utils/getPrecaturNextStageOption';
import {
  getPrecaturRuleItemsByStage,
  type PrecaturStageRuleLike,
} from '@/precatur-stage-rules/utils/getPrecaturRuleItemsByStage';
import { i18n, type MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

// filled   = já tem arquivo
// blocking = falta e trava a próxima etapa (o único vermelho da tela)
// later    = falta, mas só é exigido numa etapa mais à frente
// optional = nenhuma etapa exige agora (condição não atendida, depois do
//            Fechado ou sem regra)
export type PrecaturDocumentRequirementState =
  | 'filled'
  | 'blocking'
  | 'later'
  | 'optional';

export type PrecaturDocumentRequirement = {
  state: PrecaturDocumentRequirementState;
  note: string | null;
};

type GetPrecaturDocumentRequirementsArgs = {
  // Tipos que a tela mostra; os exigidos pelas regras entram mesmo fora daqui
  documentTypes: string[];
  presentTypes: Set<string>;
  // Regras da análise (objeto regraEtapa); só valem as do campo de etapa
  rules: PrecaturStageRuleLike[];
  stageFieldName: string;
  stageOptions: PrecaturStageOption[];
  // Etapa atual da análise; sem análise, nada trava
  currentStage: string | null | undefined;
  analysisRecord: Record<string, unknown> | null;
  civilStatus: string | null | undefined;
  // null = ainda não se sabe: o processo do precatório segue exigido
  hasPrecatorioNumber: boolean | null;
  laterNotes: Readonly<Record<string, string>>;
};

const {
  ruleItemPrefix,
  fiscalMirrorIfPositiveRuleKey,
  fiscalMirrorDocumentType,
  certificateFieldPrefix,
  positiveCertificateValue,
  civilCertificateIfMarriedRuleKey,
  civilCertificateDocumentType,
  marriedCivilStatuses,
  precatorioProcessIfNumberRuleKey,
  precatorioProcessDocumentType,
} = PRECATUR_DOCUMENT_FOLDER;

const CONDITION_NOTES: Record<string, MessageDescriptor> = {
  [fiscalMirrorDocumentType]: msg`only if there is a positive certificate`,
  [civilCertificateDocumentType]: msg`only if married or in a common-law union`,
  [precatorioProcessDocumentType]: msg`only once there is a precatório number`,
};

// Item de regra → tipo de documento e se a condição dele vale para este caso
const parseRuleItem = (
  ruleItem: string,
  {
    analysisRecord,
    civilStatus,
    hasPrecatorioNumber,
  }: Pick<
    GetPrecaturDocumentRequirementsArgs,
    'analysisRecord' | 'civilStatus' | 'hasPrecatorioNumber'
  >,
) => {
  if (!ruleItem.startsWith(ruleItemPrefix)) {
    return null;
  }

  const key = ruleItem.slice(ruleItemPrefix.length);

  if (key === fiscalMirrorIfPositiveRuleKey) {
    return {
      documentType: fiscalMirrorDocumentType,
      isConditionMet: Object.entries(analysisRecord ?? {}).some(
        ([fieldName, value]) =>
          fieldName.startsWith(certificateFieldPrefix) &&
          value === positiveCertificateValue,
      ),
    };
  }

  if (key === civilCertificateIfMarriedRuleKey) {
    return {
      documentType: civilCertificateDocumentType,
      isConditionMet:
        isDefined(civilStatus) &&
        (marriedCivilStatuses as readonly string[]).includes(civilStatus),
    };
  }

  if (key === precatorioProcessIfNumberRuleKey) {
    return {
      documentType: precatorioProcessDocumentType,
      isConditionMet: hasPrecatorioNumber !== false,
    };
  }

  return { documentType: key, isConditionMet: true };
};

export const getPrecaturDocumentRequirements = ({
  documentTypes,
  presentTypes,
  rules,
  stageFieldName,
  stageOptions,
  currentStage,
  analysisRecord,
  civilStatus,
  hasPrecatorioNumber,
  laterNotes,
}: GetPrecaturDocumentRequirementsArgs) => {
  const context = { analysisRecord, civilStatus, hasPrecatorioNumber };
  // Mesma leitura das regras e mesmas etapas à frente que o servidor e os
  // pontos vermelhos do painel (inclui a aprovação depois da última etapa)
  const itemsByStage = getPrecaturRuleItemsByStage({ rules, stageFieldName });
  const stagesAhead = getPrecaturStagesAhead({
    options: stageOptions,
    currentValue: currentStage,
  });

  // Primeira etapa à frente que exige cada tipo (condição atendida)
  const requiredAtByType = new Map<string, PrecaturStageOption>();
  // Primeira etapa à frente com documento faltando: é ela que trava
  let blockingStage: PrecaturStageOption | null = null;
  const blockingDocumentTypes: string[] = [];

  for (const stage of stagesAhead) {
    for (const ruleItem of itemsByStage.get(stage.value) ?? []) {
      const parsed = parseRuleItem(ruleItem, context);

      if (!isDefined(parsed) || !parsed.isConditionMet) {
        continue;
      }

      if (!requiredAtByType.has(parsed.documentType)) {
        requiredAtByType.set(parsed.documentType, stage);
      }

      if (presentTypes.has(parsed.documentType)) {
        continue;
      }

      if (blockingStage === null) {
        blockingStage = stage;
      }

      if (
        blockingStage.value === stage.value &&
        !blockingDocumentTypes.includes(parsed.documentType)
      ) {
        blockingDocumentTypes.push(parsed.documentType);
      }
    }
  }

  // Tipos com condição (em qualquer etapa) que não vale para este caso
  const conditionalOffTypes = new Set(
    [...itemsByStage.values()]
      .flat()
      .map((ruleItem) => parseRuleItem(ruleItem, context))
      .filter(
        (parsed): parsed is NonNullable<typeof parsed> =>
          isDefined(parsed) && !parsed.isConditionMet,
      )
      .map((parsed) => parsed.documentType),
  );

  const byType = new Map<string, PrecaturDocumentRequirement>();

  // Exigido por regra conta mesmo sem bloco na tela (ex.: tipo "Outro" ou novo)
  for (const documentType of new Set([
    ...documentTypes,
    ...requiredAtByType.keys(),
  ])) {
    const requiredAt = requiredAtByType.get(documentType);

    if (presentTypes.has(documentType)) {
      byType.set(documentType, { state: 'filled', note: null });
    } else if (isDefined(requiredAt)) {
      const stageLabel = requiredAt.label;

      byType.set(documentType, {
        state: blockingDocumentTypes.includes(documentType)
          ? 'blocking'
          : 'later',
        note: t`required for ${stageLabel}`,
      });
    } else if (conditionalOffTypes.has(documentType)) {
      const conditionNote = CONDITION_NOTES[documentType];

      byType.set(documentType, {
        state: 'optional',
        note: isDefined(conditionNote) ? i18n._(conditionNote) : null,
      });
    } else {
      byType.set(documentType, {
        state: 'optional',
        note: laterNotes[documentType] ?? null,
      });
    }
  }

  return {
    byType,
    blockingStageLabel:
      (blockingStage as PrecaturStageOption | null)?.label ?? null,
    // O que falta para a etapa que trava, na ordem da regra: é daqui que sai o
    // resumo do topo (não das linhas da tela), para nada exigido ficar de fora
    blockingDocumentTypes,
    // Tipos exigidos em alguma etapa à frente (condição atendida)
    requiredDocumentTypes: [...requiredAtByType.keys()],
    hasStagesAhead: stagesAhead.length > 0,
  };
};
