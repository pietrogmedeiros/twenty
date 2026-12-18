import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { PRECATUR_STAGE_MOVE_CHECK_QUERY } from '@/precatur-stage-move/graphql/PrecaturStageMoveCheckQuery';
import { type PrecaturStageMoveCheck } from '@/precatur-stage-move/types/PrecaturStageMoveCheck';
import { useCallback } from 'react';

// Pergunta ao servidor o que falta para o registro entrar na etapa (a mesma
// conta da validação). Sempre na rede: o estado muda a cada anexo e edição.
export const useFetchPrecaturStageMoveCheck = () => {
  const apolloCoreClient = useApolloCoreClient();

  const fetchPrecaturStageMoveCheck = useCallback(
    async (variables: {
      objectNameSingular: string;
      recordId: string;
      stageFieldName: string;
      stageValue: string;
    }): Promise<PrecaturStageMoveCheck | null> => {
      const { data } = await apolloCoreClient.query<{
        precaturStageMoveCheck: PrecaturStageMoveCheck | null;
      }>({
        query: PRECATUR_STAGE_MOVE_CHECK_QUERY,
        variables,
        fetchPolicy: 'network-only',
      });

      return data?.precaturStageMoveCheck ?? null;
    },
    [apolloCoreClient],
  );

  return { fetchPrecaturStageMoveCheck };
};
