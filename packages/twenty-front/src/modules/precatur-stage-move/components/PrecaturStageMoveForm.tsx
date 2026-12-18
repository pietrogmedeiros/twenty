import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { getLabelIdentifierFieldValue } from '@/object-metadata/utils/getLabelIdentifierFieldValue';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { type ObjectRecord } from '@/object-record/types/ObjectRecord';
import { PrecaturStageMoveDocumentList } from '@/precatur-stage-move/components/PrecaturStageMoveDocumentList';
import { PrecaturStageMoveFieldList } from '@/precatur-stage-move/components/PrecaturStageMoveFieldList';
import { PRECATUR_STAGE_MOVE_MODAL_ID } from '@/precatur-stage-move/constants/PrecaturStageMoveModalId';
import {
  PrecaturStageMoveDraftContext,
  type PrecaturStageMoveDraftContextValue,
} from '@/precatur-stage-move/contexts/PrecaturStageMoveDraftContext';
import { useFetchPrecaturStageMoveCheck } from '@/precatur-stage-move/hooks/useFetchPrecaturStageMoveCheck';
import { precaturStageMoveAttachmentsState } from '@/precatur-stage-move/states/precaturStageMoveAttachmentsState';
import {
  type PrecaturStageMoveCheck,
  type PrecaturStageMoveMissingItem,
} from '@/precatur-stage-move/types/PrecaturStageMoveCheck';
import { type PrecaturStageMoveRequest } from '@/precatur-stage-move/types/PrecaturStageMoveRequest';
import { getPrecaturStageMoveDraftFieldChange } from '@/precatur-stage-move/utils/getPrecaturStageMoveDraftFieldChange';
import { getPrecaturStageMoveDraftRecordId } from '@/precatur-stage-move/utils/getPrecaturStageMoveDraftRecordId';
import { getPrecaturStageMoveItemStates } from '@/precatur-stage-move/utils/getPrecaturStageMoveItemStates';
import { useHotkeysOnFocusedElement } from '@/ui/utilities/hotkey/hooks/useHotkeysOnFocusedElement';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { useStore } from 'jotai';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Key } from 'ts-key-enum';
import { isDefined } from 'twenty-shared/utils';
import { Button } from 'twenty-ui/input';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { getErrorMessageFromApolloError } from '~/utils/get-error-message-from-apollo-error.util';

const DEAL_OBJECT_NAME = 'negociacao';
const INSTANCE_ID = 'precatur-stage-move';

const StyledContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
  max-height: 80vh;
  min-width: 0;
`;

const StyledHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledTitle = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledSubtitle = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
  overflow-y: auto;
`;

const StyledSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledSectionTitle = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const StyledError = styled.div`
  background: ${themeCssVariables.background.transparent.danger};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.danger};
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[2]};
`;

const StyledFooter = styled.div`
  align-items: center;
  border-top: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
  padding-top: ${themeCssVariables.spacing[3]};
`;

const StyledActions = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const isSameItem = (
  itemA: PrecaturStageMoveMissingItem,
  itemB: PrecaturStageMoveMissingItem,
) => itemA.kind === itemB.kind && itemA.name === itemB.name;

const getMissingDocumentTypes = (check: PrecaturStageMoveCheck) =>
  new Set(
    check.missingItems
      .filter((item) => item.kind === 'document')
      .map((item) => item.name),
  );

type PrecaturStageMoveFormProps = {
  request: PrecaturStageMoveRequest;
  onSaved: () => void;
  onCancel: () => void;
};

// Pop-up da mudança de etapa barrada: pede só o que falta, num rascunho do
// registro, e em "Salvar e mover" grava os campos e a etapa numa gravação só
// (os do negócio ligado vão antes, porque são outro registro). "Salvar sem
// mover" grava o que já foi preenchido e deixa o card onde está. Cancelar não
// grava nada e manda para a lixeira os documentos anexados aqui.
export const PrecaturStageMoveForm = ({
  request,
  onSaved,
  onCancel,
}: PrecaturStageMoveFormProps) => {
  const { objectNameSingular, recordId, check, extraInput } = request;
  const store = useStore();

  const { objectMetadataItem } = useObjectMetadataItem({ objectNameSingular });
  const { objectMetadataItems } = useObjectMetadataItems();
  const dealObjectMetadataItem = objectMetadataItems.find(
    (item) => item.nameSingular === DEAL_OBJECT_NAME,
  );

  const { updateOneRecord } = useUpdateOneRecord();
  const { fetchPrecaturStageMoveCheck } = useFetchPrecaturStageMoveCheck();

  // Itens pedidos: os da recusa e os que uma nova conferência acrescentar
  const [items, setItems] = useState(check.missingItems);
  const [missingDocumentTypes, setMissingDocumentTypes] = useState(() =>
    getMissingDocumentTypes(check),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { createdAttachmentIds, uploadingCount } = useAtomStateValue(
    precaturStageMoveAttachmentsState,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const dealId = check.dealId;
  const hasDealItems = items.some((item) => item.kind === 'dealField');
  const hasDocumentItems = items.some((item) => item.kind === 'document');

  const draftRecordId = getPrecaturStageMoveDraftRecordId(recordId);
  const draftDealId = isDefined(dealId)
    ? getPrecaturStageMoveDraftRecordId(dealId)
    : null;

  // Registro completo (o Kanban só carrega os campos do cartão)
  const { record: loadedRecord, loading: isRecordLoading } = useFindOneRecord({
    objectNameSingular,
    objectRecordId: recordId,
  });
  const { record: loadedDeal, loading: isDealLoading } = useFindOneRecord({
    objectNameSingular: isDefined(dealObjectMetadataItem)
      ? DEAL_OBJECT_NAME
      : objectNameSingular,
    objectRecordId: dealId ?? undefined,
    skip:
      !hasDealItems || !isDefined(dealId) || !isDefined(dealObjectMetadataItem),
  });

  // Rascunhos: cópias no record store com id próprio, semeadas uma vez
  // O que vai ao servidor em "Salvar e mover", por rascunho
  const [draftInputs, setDraftInputs] = useState<
    Record<string, Record<string, unknown>>
  >({});
  const [isRecordDraftReady, setIsRecordDraftReady] = useState(false);
  const [isDealDraftReady, setIsDealDraftReady] = useState(false);

  useEffect(() => {
    if (isRecordDraftReady || isRecordLoading) {
      return;
    }

    const source =
      loadedRecord ??
      (store.get(recordStoreFamilyState.atomFamily(recordId)) as
        | ObjectRecord
        | null
        | undefined);

    store.set(recordStoreFamilyState.atomFamily(draftRecordId), {
      ...(source ?? {}),
      id: draftRecordId,
    } as ObjectRecord);
    setIsRecordDraftReady(true);
  }, [
    draftRecordId,
    isRecordDraftReady,
    isRecordLoading,
    loadedRecord,
    recordId,
    store,
  ]);

  useEffect(() => {
    if (
      isDealDraftReady ||
      !isDefined(draftDealId) ||
      !hasDealItems ||
      isDealLoading
    ) {
      return;
    }

    store.set(recordStoreFamilyState.atomFamily(draftDealId), {
      ...(loadedDeal ?? {}),
      id: draftDealId,
    } as ObjectRecord);
    setIsDealDraftReady(true);
  }, [
    draftDealId,
    hasDealItems,
    isDealDraftReady,
    isDealLoading,
    loadedDeal,
    store,
  ]);

  // Ao fechar, os rascunhos somem do record store
  useEffect(
    () => () => {
      store.set(recordStoreFamilyState.atomFamily(draftRecordId), null);

      if (isDefined(draftDealId)) {
        store.set(recordStoreFamilyState.atomFamily(draftDealId), null);
      }
    },
    [draftDealId, draftRecordId, store],
  );

  const setDraftInput = useCallback(
    (draftId: string, input: Record<string, unknown>) => {
      setDraftInputs((previous) => ({
        ...previous,
        [draftId]: { ...previous[draftId], ...input },
      }));
    },
    [],
  );

  const draftContextValue = useMemo<PrecaturStageMoveDraftContextValue>(
    () => ({
      isDraftRecordId: (id) => id === draftRecordId || id === draftDealId,
      persistDraftField: ({
        recordId: id,
        fieldDefinition,
        valueToPersist,
      }) => {
        const { input, storeValues } = getPrecaturStageMoveDraftFieldChange({
          fieldDefinition,
          valueToPersist,
        });
        const current = store.get(recordStoreFamilyState.atomFamily(id));

        store.set(recordStoreFamilyState.atomFamily(id), {
          ...(current ?? { id }),
          ...storeValues,
        } as ObjectRecord);
        setDraftInput(id, input);
      },
      setDraftInput,
    }),
    [draftDealId, draftRecordId, setDraftInput, store],
  );

  const draftRecord = useAtomFamilyStateValue(
    recordStoreFamilyState,
    draftRecordId,
  ) as Record<string, unknown> | null | undefined;
  const draftDeal = useAtomFamilyStateValue(
    recordStoreFamilyState,
    draftDealId ?? draftRecordId,
  ) as Record<string, unknown> | null | undefined;

  const itemStates = getPrecaturStageMoveItemStates({
    items,
    recordFields: objectMetadataItem.fields,
    dealFields: dealObjectMetadataItem?.fields ?? [],
    draftRecord,
    draftDeal: isDefined(draftDealId) ? draftDeal : null,
    missingDocumentTypes,
  });

  const advisoryStates = getPrecaturStageMoveItemStates({
    items: check.advisoryItems,
    recordFields: objectMetadataItem.fields,
    dealFields: [],
    draftRecord,
    draftDeal: null,
    missingDocumentTypes,
  });

  const doneCount = itemStates.filter((state) => state.isDone).length;
  const isDraftReady =
    isRecordDraftReady &&
    (!hasDealItems || !isDefined(dealId) || isDealDraftReady);
  const canSave = isDraftReady && !isSubmitting && uploadingCount === 0;
  const canSubmit = canSave && doneCount === itemStates.length;
  const hasDraftChanges = Object.values(draftInputs).some(
    (input) => Object.keys(input).length > 0,
  );
  const canSaveWithoutMoving =
    canSave && (hasDraftChanges || createdAttachmentIds.length > 0);

  const refreshCheck = useCallback(async () => {
    const refreshedCheck = await fetchPrecaturStageMoveCheck({
      objectNameSingular,
      recordId,
      stageFieldName: check.stageFieldName,
      stageValue: check.stageValue,
    }).catch(() => null);

    if (!isDefined(refreshedCheck)) {
      return;
    }

    setMissingDocumentTypes(getMissingDocumentTypes(refreshedCheck));
    setItems((previousItems) => [
      ...previousItems,
      ...refreshedCheck.missingItems.filter(
        (item) => !previousItems.some((previous) => isSameItem(previous, item)),
      ),
    ]);
  }, [
    check.stageFieldName,
    check.stageValue,
    fetchPrecaturStageMoveCheck,
    objectNameSingular,
    recordId,
  ]);

  // Grava o rascunho: o negócio ligado antes (é outro registro) e depois o
  // registro, com a etapa e a posição só quando for para mover
  const saveDrafts = useCallback(
    async ({ shouldMoveStage }: { shouldMoveStage: boolean }) => {
      setIsSubmitting(true);
      setErrorMessage(null);

      try {
        const dealInput = isDefined(draftDealId)
          ? draftInputs[draftDealId]
          : undefined;

        if (
          isDefined(dealId) &&
          isDefined(dealInput) &&
          Object.keys(dealInput).length > 0
        ) {
          await updateOneRecord({
            objectNameSingular: DEAL_OBJECT_NAME,
            idToUpdate: dealId,
            updateOneRecordInput: dealInput,
          });
        }

        const recordInput = shouldMoveStage
          ? {
              ...draftInputs[draftRecordId],
              ...extraInput,
              [check.stageFieldName]: check.stageValue,
            }
          : draftInputs[draftRecordId];

        if (isDefined(recordInput) && Object.keys(recordInput).length > 0) {
          await updateOneRecord({
            objectNameSingular,
            idToUpdate: recordId,
            updateOneRecordInput: recordInput,
          });
        }

        onSaved();
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? getErrorMessageFromApolloError(error)
            : shouldMoveStage
              ? 'Não foi possível mudar a etapa.'
              : 'Não foi possível salvar.',
        );
        setIsSubmitting(false);
        await refreshCheck();
      }
    },
    [
      check.stageFieldName,
      check.stageValue,
      dealId,
      draftDealId,
      draftInputs,
      draftRecordId,
      extraInput,
      objectNameSingular,
      onSaved,
      recordId,
      refreshCheck,
      updateOneRecord,
    ],
  );

  const handleSubmit = useCallback(async () => {
    if (!canSubmit) {
      return;
    }

    await saveDrafts({ shouldMoveStage: true });
  }, [canSubmit, saveDrafts]);

  const handleSaveWithoutMoving = useCallback(async () => {
    if (!canSaveWithoutMoving) {
      return;
    }

    await saveDrafts({ shouldMoveStage: false });
  }, [canSaveWithoutMoving, saveDrafts]);

  // Enter conclui (com um editor de campo aberto, o Enter é dele)
  useHotkeysOnFocusedElement({
    keys: [Key.Enter],
    callback: () => {
      void handleSubmit();
    },
    focusId: PRECATUR_STAGE_MOVE_MODAL_ID,
    dependencies: [handleSubmit],
  });

  const labelIdentifierField = objectMetadataItem.fields.find(
    (field) => field.id === objectMetadataItem.labelIdentifierFieldMetadataId,
  );
  const recordName = isDefined(loadedRecord)
    ? getLabelIdentifierFieldValue(loadedRecord, labelIdentifierField)
    : '';

  const fieldStates = itemStates.filter((state) => state.item.kind === 'field');
  const dealFieldStates = itemStates.filter(
    (state) => state.item.kind === 'dealField',
  );
  const documentStates = itemStates.filter(
    (state) => state.item.kind === 'document',
  );

  return (
    <PrecaturStageMoveDraftContext.Provider value={draftContextValue}>
      <StyledContainer>
        <StyledHeader>
          <StyledTitle>
            {recordName !== ''
              ? `Mover "${recordName}" para ${check.stageLabel}`
              : `Mover para ${check.stageLabel}`}
          </StyledTitle>
          <StyledSubtitle>
            {`Para entrar nesta etapa, preencha os itens abaixo (${doneCount} de ${itemStates.length} preenchidos).`}
          </StyledSubtitle>
        </StyledHeader>
        <StyledBody>
          {fieldStates.length > 0 && (
            <StyledSection>
              <StyledSectionTitle>
                {objectMetadataItem.labelSingular}
              </StyledSectionTitle>
              <PrecaturStageMoveFieldList
                instanceId={`${INSTANCE_ID}-record`}
                objectMetadataItem={objectMetadataItem}
                draftRecordId={draftRecordId}
                isLoading={!isRecordDraftReady}
                itemStates={fieldStates}
                stageLabel={check.stageLabel}
              />
            </StyledSection>
          )}
          {dealFieldStates.length > 0 &&
            isDefined(dealObjectMetadataItem) &&
            (isDefined(draftDealId) ? (
              <StyledSection>
                <StyledSectionTitle>
                  {`${dealObjectMetadataItem.labelSingular} ligada a este registro`}
                </StyledSectionTitle>
                <PrecaturStageMoveFieldList
                  instanceId={`${INSTANCE_ID}-deal`}
                  objectMetadataItem={dealObjectMetadataItem}
                  draftRecordId={draftDealId}
                  isLoading={!isDealDraftReady}
                  itemStates={dealFieldStates}
                  stageLabel={check.stageLabel}
                />
              </StyledSection>
            ) : (
              <StyledError>
                Este registro não está ligado a um negócio: ligue o negócio
                antes de mudar a etapa.
              </StyledError>
            ))}
          {hasDocumentItems && (
            <StyledSection>
              <StyledSectionTitle>Documentos</StyledSectionTitle>
              <PrecaturStageMoveDocumentList
                objectNameSingular={objectNameSingular}
                recordId={recordId}
                documentStates={documentStates}
                onUploaded={refreshCheck}
              />
            </StyledSection>
          )}
          {advisoryStates.length > 0 && (
            <StyledSection>
              <StyledSectionTitle>Recomendado (não trava)</StyledSectionTitle>
              <PrecaturStageMoveFieldList
                instanceId={`${INSTANCE_ID}-advisory`}
                objectMetadataItem={objectMetadataItem}
                draftRecordId={draftRecordId}
                isLoading={!isRecordDraftReady}
                itemStates={advisoryStates}
                stageLabel={check.stageLabel}
                isAdvisory
              />
            </StyledSection>
          )}
          {isDefined(errorMessage) && <StyledError>{errorMessage}</StyledError>}
        </StyledBody>
        <StyledFooter>
          <StyledActions>
            <Button
              title="Cancelar"
              variant="secondary"
              disabled={uploadingCount > 0}
              onClick={onCancel}
            />
            <Button
              title="Salvar sem mover"
              variant="secondary"
              disabled={!canSaveWithoutMoving}
              onClick={() => {
                void handleSaveWithoutMoving();
              }}
            />
            <Button
              title="Salvar e mover"
              variant="primary"
              accent="blue"
              isLoading={isSubmitting}
              disabled={!canSubmit}
              onClick={() => {
                void handleSubmit();
              }}
            />
          </StyledActions>
        </StyledFooter>
      </StyledContainer>
    </PrecaturStageMoveDraftContext.Provider>
  );
};
