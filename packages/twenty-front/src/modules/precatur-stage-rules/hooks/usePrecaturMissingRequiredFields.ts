import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { PRECATUR_STAGE_RULE_OBJECT_NAME } from '@/precatur-stage-rules/constants/PrecaturStageRuleObjectName';
import { PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS } from '@/precatur-stage-rules/constants/PrecaturStageRuleRecordGqlFields';
import { useIsPrecaturStageRulesEnabled } from '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled';
import { type PrecaturStageRule } from '@/precatur-stage-rules/types/PrecaturStageRule';
import { getPrecaturAdvisoryFields } from '@/precatur-stage-rules/utils/getPrecaturAdvisoryFields';
import { getPrecaturMissingRequiredFields } from '@/precatur-stage-rules/utils/getPrecaturMissingRequiredFields';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useMemo } from 'react';
import { isDefined } from 'twenty-shared/utils';

// Campos que faltam para o card avançar de etapa (ver
// getPrecaturMissingRequiredFields). Chamar UMA vez por painel (FieldsWidget)
// e repassar o resultado às seções: cada chamada é uma consulta às regras.
export const usePrecaturMissingRequiredFields = ({
  objectNameSingular,
  recordId,
}: {
  objectNameSingular: string;
  recordId: string;
}): Map<string, string> =>
  usePrecaturStageRuleFieldMarks({ objectNameSingular, recordId })
    .missingRequiredFields;

export type PrecaturStageRuleFieldMarks = {
  // Campo → etapa que o exige (ponto vermelho: trava a próxima etapa)
  missingRequiredFields: Map<string, string>;
  // Campo → etapa que o cita como "aviso:" (ponto âmbar: não trava)
  advisoryFields: Map<string, string>;
};

// Ponto vermelho e ponto âmbar do painel, com UMA consulta às regras
export const usePrecaturStageRuleFieldMarks = ({
  objectNameSingular,
  recordId,
}: {
  objectNameSingular: string;
  recordId: string;
}): PrecaturStageRuleFieldMarks => {
  const isEnabled = useIsPrecaturStageRulesEnabled();

  const { objectMetadataItem } = useObjectMetadataItem({ objectNameSingular });

  const recordStore = useAtomFamilyStateValue(recordStoreFamilyState, recordId);

  const filter = useMemo(
    () => ({ objectNameSingular: { eq: objectNameSingular } }),
    [objectNameSingular],
  );

  // Ordem de criação: com regra duplicada vale a última, como no servidor.
  // Este hook roda no painel de campos de todo registro: sem o objeto de
  // regras no workspace, buscar por ele quebraria o painel inteiro (o Twenty
  // procura os metadados antes de olhar o skip). Nesse caso a consulta, que já
  // fica desligada, aponta para o objeto do próprio painel, que sempre existe.
  const { records: rules } = useFindManyRecords<PrecaturStageRule>({
    objectNameSingular: isEnabled
      ? PRECATUR_STAGE_RULE_OBJECT_NAME
      : objectNameSingular,
    filter,
    orderBy: [{ createdAt: 'AscNullsFirst' }],
    recordGqlFields: PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS,
    skip: !isEnabled || objectNameSingular === '',
  });

  return useMemo(() => {
    if (!isEnabled || !isDefined(recordStore)) {
      return {
        missingRequiredFields: new Map<string, string>(),
        advisoryFields: new Map<string, string>(),
      };
    }

    const params = {
      rules,
      fields: objectMetadataItem.fields,
      record: recordStore as Record<string, unknown>,
    };
    const missingRequiredFields = getPrecaturMissingRequiredFields(params);
    const advisoryFields = getPrecaturAdvisoryFields(params);

    // Vermelho vence: campo que já trava não aparece também como aviso
    for (const fieldName of missingRequiredFields.keys()) {
      advisoryFields.delete(fieldName);
    }

    return { missingRequiredFields, advisoryFields };
  }, [isEnabled, recordStore, rules, objectMetadataItem.fields]);
};
