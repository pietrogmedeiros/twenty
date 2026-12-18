import { useDeleteOneRecord } from '@/object-record/hooks/useDeleteOneRecord';
import { PrecaturStageMoveForm } from '@/precatur-stage-move/components/PrecaturStageMoveForm';
import { PRECATUR_STAGE_MOVE_MODAL_ID } from '@/precatur-stage-move/constants/PrecaturStageMoveModalId';
import { precaturStageMoveAttachmentsState } from '@/precatur-stage-move/states/precaturStageMoveAttachmentsState';
import { precaturStageMoveRequestState } from '@/precatur-stage-move/states/precaturStageMoveRequestState';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { ModalStatefulWrapper } from '@/ui/layout/modal/components/ModalStatefulWrapper';
import { useModal } from '@/ui/layout/modal/hooks/useModal';
import { useAtomState } from '@/ui/utilities/state/jotai/hooks/useAtomState';
import { useCallback } from 'react';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

const EMPTY_ATTACHMENTS = { createdAttachmentIds: [], uploadingCount: 0 };

// Montado uma vez no layout: o Kanban, o campo de etapa do painel e a tabela
// só preenchem o pedido (useOpenPrecaturStageMoveModal) e abrem este pop-up
export const PrecaturStageMoveModal = () => {
  const [precaturStageMoveRequest, setPrecaturStageMoveRequest] = useAtomState(
    precaturStageMoveRequestState,
  );
  const [precaturStageMoveAttachments, setPrecaturStageMoveAttachments] =
    useAtomState(precaturStageMoveAttachmentsState);
  const { closeModal } = useModal();
  const { deleteOneRecord: deleteOneAttachment } = useDeleteOneRecord({
    objectNameSingular: CoreObjectNameSingular.Attachment,
  });
  const { enqueueInfoSnackBar, enqueueErrorSnackBar } = useSnackBar();

  // Depois de salvar: o que foi anexado fica
  const handleSaved = useCallback(() => {
    closeModal(PRECATUR_STAGE_MOVE_MODAL_ID);
    setPrecaturStageMoveRequest(null);
    setPrecaturStageMoveAttachments(EMPTY_ATTACHMENTS);
  }, [
    closeModal,
    setPrecaturStageMoveAttachments,
    setPrecaturStageMoveRequest,
  ]);

  // Cancelar, Esc ou clique fora: nada fica, nem os anexos enviados aqui
  // (vão para a lixeira, como uma exclusão na aba Arquivos). Com um envio em
  // andamento não fecha, senão o anexo nasceria depois da limpeza
  const handleCancel = useCallback(() => {
    const { createdAttachmentIds, uploadingCount } =
      precaturStageMoveAttachments;

    if (uploadingCount > 0) {
      return;
    }

    closeModal(PRECATUR_STAGE_MOVE_MODAL_ID);
    setPrecaturStageMoveRequest(null);
    setPrecaturStageMoveAttachments(EMPTY_ATTACHMENTS);

    if (createdAttachmentIds.length === 0) {
      return;
    }

    void Promise.allSettled(
      createdAttachmentIds.map((attachmentId) =>
        deleteOneAttachment(attachmentId),
      ),
    ).then((results) => {
      const failedCount = results.filter(
        (result) => result.status === 'rejected',
      ).length;

      if (failedCount > 0) {
        enqueueErrorSnackBar({
          message: `Não foi possível desfazer ${failedCount} anexo(s) do pop-up: remova pela aba Arquivos.`,
        });

        return;
      }

      enqueueInfoSnackBar({
        message:
          createdAttachmentIds.length === 1
            ? 'Mudança cancelada: o documento anexado foi para a lixeira.'
            : `Mudança cancelada: os ${createdAttachmentIds.length} documentos anexados foram para a lixeira.`,
      });
    });
  }, [
    closeModal,
    deleteOneAttachment,
    enqueueErrorSnackBar,
    enqueueInfoSnackBar,
    precaturStageMoveAttachments,
    setPrecaturStageMoveAttachments,
    setPrecaturStageMoveRequest,
  ]);

  return (
    <ModalStatefulWrapper
      modalInstanceId={PRECATUR_STAGE_MOVE_MODAL_ID}
      isClosable
      onClose={handleCancel}
      // quem fecha é o handleCancel (que pode recusar durante um envio)
      shouldCloseModalOnClickOutsideOrEscape={false}
      padding="large"
      renderInDocumentBody
      dataGloballyPreventClickOutside
      smallBorderRadius
      autoHeight
    >
      {isDefined(precaturStageMoveRequest) && (
        <PrecaturStageMoveForm
          key={`${precaturStageMoveRequest.recordId}:${precaturStageMoveRequest.check.stageValue}`}
          request={precaturStageMoveRequest}
          onSaved={handleSaved}
          onCancel={handleCancel}
        />
      )}
    </ModalStatefulWrapper>
  );
};
