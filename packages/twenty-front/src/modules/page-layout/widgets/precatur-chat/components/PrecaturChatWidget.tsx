import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { getObjectRecordIdentifier } from '@/object-metadata/utils/getObjectRecordIdentifier';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { type PageLayoutWidget } from '@/page-layout/types/PageLayoutWidget';
import { PrecaturChatThread } from '@/precatur-chat/components/PrecaturChatThread';
import { PRECATUR_CHAT_DEAL_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatDealObjectName';
import { PRECATUR_CHAT_PRECATORIO_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatPrecatorioObjectName';
import { PRECATUR_CHAT_CASE_OBJECTS } from '@/precatur-chat/constants/PrecaturChatThreadAnchors';
import { useIsPrecaturChatEnabled } from '@/precatur-chat/hooks/useIsPrecaturChatEnabled';
import { usePrecaturChatThreadTarget } from '@/precatur-chat/hooks/usePrecaturChatThreadTarget';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';
import { type PrecaturChatThreadTarget } from '@/precatur-chat/utils/getPrecaturChatThreadTarget';
import { useTargetRecord } from '@/ui/layout/contexts/useTargetRecord';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { getPrecaturChatThreadKey } from '@/precatur-chat/utils/getPrecaturChatThreadKey';
import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// A aba não limita a altura dos widgets; sem altura fixa a página inteira
// rolaria em vez da lista de mensagens (barra superior + abas ≈ 112px)
const StyledContainer = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 112px);
  min-height: 420px;
  width: 100%;
`;

const StyledAnchorNotice = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledNotConfigured = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.md};
  padding: ${themeCssVariables.spacing[6]};
  text-align: center;
`;

type PrecaturChatWidgetProps = {
  widget: PageLayoutWidget;
};

export const PrecaturChatWidget = ({
  widget: _widget,
}: PrecaturChatWidgetProps) => {
  const isPrecaturChatEnabled = useIsPrecaturChatEnabled();

  if (!isPrecaturChatEnabled) {
    return (
      <StyledNotConfigured>
        O chat ainda não foi ativado neste workspace.
      </StyledNotConfigured>
    );
  }

  return <PrecaturChatWidgetContent />;
};

const PrecaturChatWidgetContent = () => {
  const targetRecord = useTargetRecord();

  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: targetRecord.targetObjectNameSingular,
  });

  const recordStore = useAtomFamilyStateValue(
    recordStoreFamilyState,
    targetRecord.id,
  );

  // Nome do registro vai junto na mensagem para a caixa "Bate-papos" e o e-mail
  const targetRecordLabel = isDefined(recordStore)
    ? getObjectRecordIdentifier({
        objectMetadataItem,
        record: recordStore,
        allowRequestsToTwentyIcons: false,
      }).name
    : objectMetadataItem.labelSingular;

  const { objectMetadataItems } = useObjectMetadataItems();

  const target: PrecaturChatTarget = {
    targetObjectNameSingular: targetRecord.targetObjectNameSingular,
    targetRecordId: targetRecord.id,
  };

  // Uma conversa por caso: Análise, Pós-compra, Pagamento, Precatório... usam
  // a conversa da negociação (ver PRECATUR_CHAT_CASE_OBJECTS). Só monta a
  // busca do caso quando o workspace tem o objeto Negociação: buscar um objeto
  // que não existe quebra o widget (ex.: Filial Salvador, que usa outro funil)
  const hasDealObject = objectMetadataItems.some(
    (item) =>
      item.nameSingular === PRECATUR_CHAT_DEAL_OBJECT_NAME && item.isActive,
  );
  const isCaseObject = isDefined(
    PRECATUR_CHAT_CASE_OBJECTS[targetRecord.targetObjectNameSingular],
  );

  if (isCaseObject && hasDealObject) {
    return (
      <PrecaturChatWidgetCaseThread
        target={target}
        targetRecordLabel={targetRecordLabel}
      />
    );
  }

  return (
    <PrecaturChatWidgetThreadView
      threadTarget={{
        ...target,
        anchorLabel: null,
        isAnchored: false,
        isResolving: false,
        hasSeveralDeals: false,
      }}
      targetRecordLabel={targetRecordLabel}
      isPrecatorioPage={false}
    />
  );
};

type PrecaturChatWidgetCaseThreadProps = {
  target: PrecaturChatTarget;
  targetRecordLabel: string;
};

const PrecaturChatWidgetCaseThread = ({
  target,
  targetRecordLabel,
}: PrecaturChatWidgetCaseThreadProps) => {
  const threadTarget = usePrecaturChatThreadTarget(target);

  return (
    <PrecaturChatWidgetThreadView
      threadTarget={threadTarget}
      targetRecordLabel={targetRecordLabel}
      isPrecatorioPage={
        target.targetObjectNameSingular === PRECATUR_CHAT_PRECATORIO_OBJECT_NAME
      }
    />
  );
};

type PrecaturChatWidgetThreadViewProps = {
  threadTarget: PrecaturChatThreadTarget;
  targetRecordLabel: string;
  isPrecatorioPage: boolean;
};

const PrecaturChatWidgetThreadView = ({
  threadTarget,
  targetRecordLabel,
  isPrecatorioPage,
}: PrecaturChatWidgetThreadViewProps) => {
  const { t } = useLingui();

  const threadLabel = threadTarget.isAnchored
    ? (threadTarget.anchorLabel ?? t`Negotiation`)
    : targetRecordLabel;

  if (threadTarget.isResolving) {
    return (
      <StyledContainer>
        <StyledAnchorNotice>{t`Loading the case conversation…`}</StyledAnchorNotice>
      </StyledContainer>
    );
  }

  const anchorLabel = threadTarget.anchorLabel;

  return (
    <StyledContainer>
      {threadTarget.isAnchored && (
        <StyledAnchorNotice>
          {isDefined(anchorLabel)
            ? t`Single conversation for the case, on the deal "${anchorLabel}": sales, legal and finance all write here.`
            : t`Single conversation for the case, on the deal: sales, legal and finance all write here.`}
        </StyledAnchorNotice>
      )}
      {/* Vários credores: no Precatório a conversa é a geral dele; nos demais
          (Pagamento, Pós-compra...) é a do próprio registro */}
      {threadTarget.hasSeveralDeals && (
        <StyledAnchorNotice>
          {isPrecatorioPage
            ? t`This precatório has more than one deal (several creditors): each deal has its own conversation. This is the general conversation of the precatório.`
            : t`The precatório of this record has more than one deal (several creditors), so this record keeps its own conversation.`}
        </StyledAnchorNotice>
      )}
      <PrecaturChatThread
        // Trocar de registro na mesma página zera resposta/encaminhar em andamento
        key={getPrecaturChatThreadKey(threadTarget)}
        targetObjectNameSingular={threadTarget.targetObjectNameSingular}
        targetRecordId={threadTarget.targetRecordId}
        targetRecordLabel={threadLabel}
      />
    </StyledContainer>
  );
};
