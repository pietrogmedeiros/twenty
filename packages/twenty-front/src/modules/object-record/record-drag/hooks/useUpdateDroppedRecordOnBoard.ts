import { useStore } from 'jotai';

import { RecordBoardContext } from '@/object-record/record-board/contexts/RecordBoardContext';
import { extractRecordPositions } from '@/object-record/record-drag/utils/extractRecordPositions';
import { recordGroupDefinitionsComponentSelector } from '@/object-record/record-group/states/selectors/recordGroupDefinitionsComponentSelector';
import { type RecordGroupDefinition } from '@/object-record/record-group/types/RecordGroupDefinition';
import { getFieldMetadataItemGqlFieldName } from '@/object-metadata/utils/getFieldMetadataItemGqlFieldName';
import { recordIndexRecordIdsByGroupComponentFamilyState } from '@/object-record/record-index/states/recordIndexRecordIdsByGroupComponentFamilyState';
import { useUpsertRecordsInStore } from '@/object-record/record-store/hooks/useUpsertRecordsInStore';
import { useOpenPrecaturStageMoveModal } from '@/precatur-stage-move/hooks/useOpenPrecaturStageMoveModal';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { type ObjectRecord } from '@/object-record/types/ObjectRecord';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useAtomComponentFamilyStateCallbackState } from '@/ui/utilities/state/jotai/hooks/useAtomComponentFamilyStateCallbackState';
import { useAtomComponentSelectorValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentSelectorValue';
import { useCallback, useContext } from 'react';
import { findByProperty, isDefined } from 'twenty-shared/utils';
import { sortByProperty } from '~/utils/array/sortByProperty';

export const useUpdateDroppedRecordOnBoard = () => {
  const store = useStore();
  const { updateOneRecord, selectFieldMetadataItem, objectMetadataItem } =
    useContext(RecordBoardContext);
  const { openPrecaturStageMoveModalOnError } = useOpenPrecaturStageMoveModal();

  const recordIndexRecordIdsByGroupCallbackFamilyState =
    useAtomComponentFamilyStateCallbackState(
      recordIndexRecordIdsByGroupComponentFamilyState,
    );

  const recordGroupDefinitions = useAtomComponentSelectorValue(
    recordGroupDefinitionsComponentSelector,
  );

  const { upsertRecordsInStore } = useUpsertRecordsInStore();
  const { enqueueErrorSnackBar } = useSnackBar();

  const updateDroppedRecordOnBoard = useCallback(
    (
      {
        recordId,
        position: newPosition,
      }: {
        recordId: string;
        position?: number;
      },
      targetRecordGroupValue: RecordGroupDefinition['value'],
    ) => {
      const initialRecord = store.get(
        recordStoreFamilyState.atomFamily(recordId),
      ) as Record<string, unknown> | null | undefined;

      if (!isDefined(initialRecord)) {
        return;
      }

      let currentRecordIdsInInitialRecordGroup: string[] = [];

      const initialRecordGroup = recordGroupDefinitions.find(
        (recordGroupDefinition) => {
          const recordIdsInGroup = store.get(
            recordIndexRecordIdsByGroupCallbackFamilyState(
              recordGroupDefinition.id,
            ),
          );

          const recordIsInGroup = recordIdsInGroup.includes(recordId);

          if (recordIsInGroup) {
            currentRecordIdsInInitialRecordGroup = recordIdsInGroup;
          }

          return recordIsInGroup;
        },
      );

      if (!isDefined(initialRecordGroup)) {
        return;
      }

      const initialRecordGroupId = initialRecordGroup.id;

      const targetRecordGroup = recordGroupDefinitions.find(
        findByProperty('value', targetRecordGroupValue),
      );

      if (!isDefined(targetRecordGroup)) {
        return;
      }

      const targetRecordGroupId = targetRecordGroup.id;

      const recordGroupColumnName = getFieldMetadataItemGqlFieldName(
        selectFieldMetadataItem,
      );

      const movingInsideSameRecordGroup =
        initialRecordGroupId === targetRecordGroupId;

      const isSamePosition = initialRecord.position === newPosition;

      if (
        movingInsideSameRecordGroup &&
        (!isDefined(newPosition) || isSamePosition)
      ) {
        return;
      }

      const indexOfDroppedRecordInInitialRecordGroup =
        currentRecordIdsInInitialRecordGroup.findIndex((id) => id === recordId);

      let currentRecordIdsInTargetRecordGroup = store.get(
        recordIndexRecordIdsByGroupCallbackFamilyState(targetRecordGroupId),
      ) as string[];

      // Precatur: o servidor pode recusar a mudança (ex.: campos obrigatórios da
      // etapa). Guardamos as colunas para devolver o card se isso acontecer.
      const initialRecordGroupIdsBeforeDrop =
        currentRecordIdsInInitialRecordGroup;
      const targetRecordGroupIdsBeforeDrop =
        currentRecordIdsInTargetRecordGroup;

      if (indexOfDroppedRecordInInitialRecordGroup === -1) {
        throw new Error(
          `Cannot find record id in initial record group ids on drop, this should not happen, recordId: ${recordId}, initialRecordGroupId: ${initialRecordGroupId}`,
        );
      }

      const newInitialGroupRecordIds =
        currentRecordIdsInInitialRecordGroup.toSpliced(
          indexOfDroppedRecordInInitialRecordGroup,
          1,
        );

      if (movingInsideSameRecordGroup) {
        currentRecordIdsInTargetRecordGroup = newInitialGroupRecordIds;
      } else {
        store.set(
          recordIndexRecordIdsByGroupCallbackFamilyState(initialRecordGroupId),
          newInitialGroupRecordIds,
        );
      }

      if (isDefined(newPosition)) {
        const targetGroupRecordsWithIds = extractRecordPositions(
          currentRecordIdsInTargetRecordGroup,
          store,
        );

        const newTargetRecordGroupWithIds = [
          ...targetGroupRecordsWithIds,
          {
            id: recordId,
            position: newPosition,
          },
        ];

        newTargetRecordGroupWithIds.sort(sortByProperty('position', 'asc'));

        store.set(
          recordIndexRecordIdsByGroupCallbackFamilyState(targetRecordGroupId),
          newTargetRecordGroupWithIds.map((record) => record.id),
        );
      } else {
        store.set(
          recordIndexRecordIdsByGroupCallbackFamilyState(targetRecordGroupId),
          [...currentRecordIdsInTargetRecordGroup, recordId],
        );
      }

      upsertRecordsInStore({
        partialRecords: [
          {
            ...initialRecord,
            id: recordId,
            __typename:
              (initialRecord as { __typename?: string })?.__typename ??
              'Record',
            [recordGroupColumnName]: targetRecordGroupValue,
            ...(isDefined(newPosition) && { position: newPosition }),
          } as ObjectRecord,
        ],
      });

      const restoreBoardBeforeDrop = async (error: Error) => {
        store.set(
          recordIndexRecordIdsByGroupCallbackFamilyState(initialRecordGroupId),
          initialRecordGroupIdsBeforeDrop,
        );

        if (!movingInsideSameRecordGroup) {
          store.set(
            recordIndexRecordIdsByGroupCallbackFamilyState(targetRecordGroupId),
            targetRecordGroupIdsBeforeDrop,
          );
        }

        upsertRecordsInStore({
          partialRecords: [initialRecord as ObjectRecord],
        });

        // Precatur: barrado por campo obrigatório, o pop-up pede o que falta
        // e conclui a mudança (com a mesma posição no destino)
        const isModalOpened = movingInsideSameRecordGroup
          ? false
          : await openPrecaturStageMoveModalOnError({
              error,
              objectNameSingular: objectMetadataItem.nameSingular,
              recordId,
              stageFieldName: recordGroupColumnName,
              stageValue: targetRecordGroupValue,
              extraInput: isDefined(newPosition)
                ? { position: newPosition }
                : undefined,
            });

        if (!isModalOpened) {
          enqueueErrorSnackBar({ apolloError: error });
        }
      };

      Promise.resolve(
        updateOneRecord({
          idToUpdate: recordId,
          updateOneRecordInput: {
            [recordGroupColumnName]: targetRecordGroupValue,
            ...(isDefined(newPosition) && { position: newPosition }),
          },
        }),
      ).catch(restoreBoardBeforeDrop);
    },
    [
      enqueueErrorSnackBar,
      objectMetadataItem.nameSingular,
      openPrecaturStageMoveModalOnError,
      recordGroupDefinitions,
      recordIndexRecordIdsByGroupCallbackFamilyState,
      selectFieldMetadataItem,
      store,
      upsertRecordsInStore,
      updateOneRecord,
    ],
  );

  return {
    updateDroppedRecordOnBoard,
  };
};
