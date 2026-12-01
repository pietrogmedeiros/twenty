import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { PRECATUR_STAGE_RULE_OBJECT_NAME } from '@/precatur-stage-rules/constants/PrecaturStageRuleObjectName';
import { PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS } from '@/precatur-stage-rules/constants/PrecaturStageRuleRecordGqlFields';
import { useIsPrecaturStageRulesEnabled } from '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled';
import { type PrecaturStageRule } from '@/precatur-stage-rules/types/PrecaturStageRule';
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
}): Map<string, string> => {
  const isEnabled = useIsPrecaturStageRulesEnabled();

  const { objectMetadataItem } = useObjectMetadataItem({ objectNameSingular });

  const recordStore = useAtomFamilyStateValue(recordStoreFamilyState, recordId);

  const filter = useMemo(
    () => ({ objectNameSingular: { eq: objectNameSingular } }),
    [objectNameSingular],
  );

  // Ordem de criação: com regra duplicada vale a última, como no servidor
  const { records: rules } = useFindManyRecords<PrecaturStageRule>({
    objectNameSingular: PRECATUR_STAGE_RULE_OBJECT_NAME,
    filter,
    orderBy: [{ createdAt: 'AscNullsFirst' }],
    recordGqlFields: PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS,
    skip: !isEnabled || objectNameSingular === '',
  });

  return useMemo(() => {
    if (!isEnabled || !isDefined(recordStore)) {
      return new Map<string, string>();
    }

    return getPrecaturMissingRequiredFields({
      rules,
      fields: objectMetadataItem.fields,
      record: recordStore as Record<string, unknown>,
    });
  }, [isEnabled, recordStore, rules, objectMetadataItem.fields]);
};
