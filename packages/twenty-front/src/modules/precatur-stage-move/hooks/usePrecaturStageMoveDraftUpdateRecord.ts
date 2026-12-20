import { type RecordUpdateHook } from '@/object-record/record-field/ui/contexts/FieldContext';
import { PrecaturStageMoveDraftContext } from '@/precatur-stage-move/contexts/PrecaturStageMoveDraftContext';
import { useContext } from 'react';

// useUpdateRecord do FieldContext dentro do pop-up (marcar/limpar campo): a
// mudança fica no rascunho; o record store já foi atualizado por quem chamou
export const usePrecaturStageMoveDraftUpdateRecord: RecordUpdateHook = () => {
  const draftContext = useContext(PrecaturStageMoveDraftContext);

  return [
    ({ variables }) => {
      const recordId = variables.where.id;

      if (draftContext !== null && typeof recordId === 'string') {
        draftContext.setDraftInput(recordId, variables.updateOneRecordInput);
      }
    },
    {},
  ];
};
