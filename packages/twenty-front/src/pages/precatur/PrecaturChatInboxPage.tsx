import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { currentWorkspaceMembersState } from '@/auth/states/currentWorkspaceMembersState';
import { PrecaturChatInboxList } from '@/precatur-chat/components/PrecaturChatInboxList';
import { PrecaturChatThread } from '@/precatur-chat/components/PrecaturChatThread';
import { PrecaturDirectConversationList } from '@/precatur-chat/components/PrecaturDirectConversationList';
import { PrecaturDirectMemberPicker } from '@/precatur-chat/components/PrecaturDirectMemberPicker';
import { PrecaturDirectThread } from '@/precatur-chat/components/PrecaturDirectThread';
import { PRECATUR_DIRECT_SEARCH_PARAM } from '@/precatur-chat/constants/PrecaturDirectSearchParam';
import { useIsPrecaturChatEnabled } from '@/precatur-chat/hooks/useIsPrecaturChatEnabled';
import { usePrecaturChatInbox } from '@/precatur-chat/hooks/usePrecaturChatInbox';
import { usePrecaturTextFieldFocus } from '@/precatur-chat/hooks/usePrecaturTextFieldFocus';
import { usePrecaturDirectConversations } from '@/precatur-chat/hooks/usePrecaturDirectConversations';
import { getPrecaturChatMemberName } from '@/precatur-chat/utils/getPrecaturChatMemberName';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { type PrecaturChatInboxThread } from '@/precatur-chat/types/PrecaturChatInboxThread';
import {
  parsePrecaturChatThreadKey,
  PRECATUR_CHAT_MESSAGE_SEARCH_PARAM,
  PRECATUR_CHAT_THREAD_SEARCH_PARAM,
} from '@/precatur-chat/utils/buildPrecaturChatMessageUrl';
import { normalizePrecaturChatSearchText } from '@/precatur-chat/utils/normalizePrecaturChatSearchText';
import { PageCardHeader } from '@/ui/layout/page/components/PageCardHeader';
import { PageCardLayout } from '@/ui/layout/page/components/PageCardLayout';
import { PageTitle } from '@/ui/utilities/page-title/components/PageTitle';
import { styled } from '@linaria/react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';
import { getAppPath, isDefined } from 'twenty-shared/utils';
import { Avatar } from 'twenty-ui/data-display';
import {
  IconExternalLink,
  IconMessageCircle,
  IconPlus,
  IconSearch,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const SELECTED_THREAD_SEARCH_PARAM = PRECATUR_CHAT_THREAD_SEARCH_PARAM;

const StyledBody = styled.div`
  display: flex;
  flex: 1;
  min-height: 0;
  width: 100%;
`;

const StyledSidebar = styled.div`
  border-right: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
  width: 340px;
`;

const StyledSidebarTop = styled.div`
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledSearch = styled.label`
  align-items: center;
  background: ${themeCssVariables.background.transparent.lighter};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
`;

const StyledSearchInput = styled.input`
  background: none;
  border: none;
  color: ${themeCssVariables.font.color.primary};
  flex: 1;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  outline: none;
`;

const StyledFilters = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledFilter = styled.button<{ isActive: boolean }>`
  background: ${({ isActive }) =>
    isActive ? themeCssVariables.background.transparent.medium : 'none'};
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${({ isActive }) =>
    isActive
      ? themeCssVariables.font.color.primary
      : themeCssVariables.font.color.tertiary};
  cursor: pointer;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
`;

const StyledList = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
`;

const StyledConversation = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
`;

const StyledConversationHeader = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[4]};
`;

const StyledConversationTitle = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledRecordLink = styled(Link)`
  align-items: center;
  color: ${themeCssVariables.color.blue};
  display: flex;
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[1]};
  text-decoration: none;
`;

const StyledPlaceholder = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex: 1;
  font-size: ${themeCssVariables.font.size.md};
  justify-content: center;
  padding: ${themeCssVariables.spacing[6]};
  text-align: center;
`;

const StyledSidebarActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledNewConversationButton = styled.button`
  align-items: center;
  background: none;
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.secondary};
  cursor: pointer;
  display: flex;
  flex-shrink: 0;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[1]};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};

  &:hover {
    background: ${themeCssVariables.background.transparent.lighter};
  }
`;

const StyledPickerTitle = styled.span`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledHeaderPerson = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

const StyledPrivateHint = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.sm};
`;

const normalize = normalizePrecaturChatSearchText;

const PrecaturChatInbox = () => {
  const { threads } = usePrecaturChatInbox({
    queryId: 'precatur-chat-inbox-page',
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchText, setSearchText] = useState('');
  const [showOnlyMine, setShowOnlyMine] = useState(true);
  // Nome do registro de uma conversa aberta por link (vem das mensagens)
  const [linkedThreadLabel, setLinkedThreadLabel] = useState<string | null>(
    null,
  );
  const [isPickingMember, setIsPickingMember] = useState(false);
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const currentWorkspaceMembers = useAtomStateValue(
    currentWorkspaceMembersState,
  );
  const { isEnabled: isDirectChatEnabled, conversations: directConversations } =
    usePrecaturDirectConversations();

  const workspaceMembersById = useMemo(
    () =>
      new Map(
        currentWorkspaceMembers.map((workspaceMember) => [
          workspaceMember.id,
          workspaceMember,
        ]),
      ),
    [currentWorkspaceMembers],
  );

  const getMemberName = (workspaceMemberId: string) => {
    const workspaceMember = workspaceMembersById.get(workspaceMemberId);

    return isDefined(workspaceMember)
      ? getPrecaturChatMemberName(workspaceMember)
      : 'Pessoa removida';
  };

  // Conversa direta aberta: /chats?direta=<id da outra pessoa>
  const directOtherMemberIdParam = searchParams.get(
    PRECATUR_DIRECT_SEARCH_PARAM,
  );
  const directOtherMemberId =
    isDirectChatEnabled &&
    isDefined(directOtherMemberIdParam) &&
    directOtherMemberIdParam !== currentWorkspaceMember?.id &&
    workspaceMembersById.has(directOtherMemberIdParam)
      ? directOtherMemberIdParam
      : null;
  const visibleDirectConversations = directConversations.filter(
    (conversation) =>
      normalize(getMemberName(conversation.otherMemberId)).includes(
        normalize(searchText),
      ),
  );

  const searchFocus = usePrecaturTextFieldFocus();

  const selectedThreadKey = searchParams.get(SELECTED_THREAD_SEARCH_PARAM);
  const highlightedMessageId = searchParams.get(
    PRECATUR_CHAT_MESSAGE_SEARCH_PARAM,
  );
  // Link de mensagem (sino, "Copiar link") para uma conversa que não está
  // entre as recentes: abre do mesmo jeito, pela chave do link
  const linkedTarget = parsePrecaturChatThreadKey(selectedThreadKey);
  const selectedThread =
    threads.find((thread) => thread.key === selectedThreadKey) ??
    (isDefined(linkedTarget) && isDefined(selectedThreadKey)
      ? {
          ...linkedTarget,
          key: selectedThreadKey,
          // O nome vem das mensagens quando a conversa carrega
          targetRecordLabel: '',
        }
      : undefined);

  const visibleThreads = threads.filter(
    (thread) =>
      (!showOnlyMine ||
        thread.isParticipant ||
        thread.key === selectedThreadKey) &&
      normalize(thread.targetRecordLabel).includes(normalize(searchText)),
  );

  const handleSelect = (thread: PrecaturChatInboxThread) => {
    setSearchParams({ [SELECTED_THREAD_SEARCH_PARAM]: thread.key });
  };

  const handleSelectDirect = (otherMemberId: string) => {
    setIsPickingMember(false);
    setSearchText('');
    setSearchParams({ [PRECATUR_DIRECT_SEARCH_PARAM]: otherMemberId });
  };

  return (
    <StyledBody>
      <StyledSidebar>
        <StyledSidebarTop>
          <StyledSearch>
            <IconSearch size={16} />
            <StyledSearchInput
              value={searchText}
              placeholder={
                isPickingMember ? 'Buscar pessoa' : 'Buscar conversa'
              }
              onChange={(event) => setSearchText(event.target.value)}
              onFocus={searchFocus.handleFocus}
              onBlur={searchFocus.releaseFocus}
            />
          </StyledSearch>
          {isPickingMember ? (
            <StyledSidebarActions>
              <StyledPickerTitle>Conversar com</StyledPickerTitle>
              <StyledFilter
                type="button"
                isActive={false}
                onClick={() => {
                  setIsPickingMember(false);
                  setSearchText('');
                }}
              >
                Cancelar
              </StyledFilter>
            </StyledSidebarActions>
          ) : (
            <StyledSidebarActions>
              <StyledFilters>
                <StyledFilter
                  type="button"
                  isActive={showOnlyMine}
                  onClick={() => setShowOnlyMine(true)}
                >
                  Minhas conversas
                </StyledFilter>
                <StyledFilter
                  type="button"
                  isActive={!showOnlyMine}
                  onClick={() => setShowOnlyMine(false)}
                >
                  Todas
                </StyledFilter>
              </StyledFilters>
              {isDirectChatEnabled && (
                <StyledNewConversationButton
                  type="button"
                  onClick={() => {
                    setIsPickingMember(true);
                    setSearchText('');
                  }}
                >
                  <IconPlus size={14} />
                  Nova conversa
                </StyledNewConversationButton>
              )}
            </StyledSidebarActions>
          )}
        </StyledSidebarTop>
        <StyledList>
          {isPickingMember ? (
            <PrecaturDirectMemberPicker
              workspaceMembers={currentWorkspaceMembers}
              currentWorkspaceMemberId={currentWorkspaceMember?.id}
              searchText={searchText}
              onPick={handleSelectDirect}
            />
          ) : (
            <>
              <PrecaturDirectConversationList
                conversations={visibleDirectConversations}
                workspaceMembersById={workspaceMembersById}
                currentWorkspaceMemberId={currentWorkspaceMember?.id}
                selectedOtherMemberId={directOtherMemberId}
                onSelect={handleSelectDirect}
              />
              <PrecaturChatInboxList
                threads={visibleThreads}
                selectedThreadKey={
                  isDefined(directOtherMemberId) ? null : selectedThreadKey
                }
                onSelect={handleSelect}
              />
            </>
          )}
        </StyledList>
      </StyledSidebar>
      <StyledConversation>
        {isDefined(directOtherMemberId) ? (
          <>
            <StyledConversationHeader>
              <StyledHeaderPerson>
                <Avatar
                  avatarUrl={
                    workspaceMembersById.get(directOtherMemberId)?.avatarUrl
                  }
                  placeholder={getMemberName(directOtherMemberId)}
                  placeholderColorSeed={directOtherMemberId}
                  type="rounded"
                  size="md"
                />
                <StyledConversationTitle>
                  {getMemberName(directOtherMemberId)}
                </StyledConversationTitle>
              </StyledHeaderPerson>
              <StyledPrivateHint>Só vocês dois veem</StyledPrivateHint>
            </StyledConversationHeader>
            <PrecaturDirectThread
              key={directOtherMemberId}
              otherMemberId={directOtherMemberId}
              otherMemberName={getMemberName(directOtherMemberId)}
            />
          </>
        ) : isDefined(selectedThread) ? (
          <>
            <StyledConversationHeader>
              <StyledConversationTitle>
                {selectedThread.targetRecordLabel ||
                  linkedThreadLabel ||
                  'Conversa'}
              </StyledConversationTitle>
              <StyledRecordLink
                to={getAppPath(AppPath.RecordShowPage, {
                  objectNameSingular: selectedThread.targetObjectNameSingular,
                  objectRecordId: selectedThread.targetRecordId,
                })}
              >
                Ver registro
                <IconExternalLink size={14} />
              </StyledRecordLink>
            </StyledConversationHeader>
            <PrecaturChatThread
              key={`${selectedThread.key}:${highlightedMessageId ?? ''}`}
              targetObjectNameSingular={selectedThread.targetObjectNameSingular}
              targetRecordId={selectedThread.targetRecordId}
              targetRecordLabel={selectedThread.targetRecordLabel}
              highlightedMessageId={highlightedMessageId}
              onTargetRecordLabelResolved={setLinkedThreadLabel}
            />
          </>
        ) : (
          <StyledPlaceholder>
            Escolha uma conversa à esquerda.
            <br />
            {isDirectChatEnabled
              ? 'Para falar com uma pessoa, use "Nova conversa". Sobre um registro, abra-o e use a aba Chat.'
              : 'Para começar uma nova, abra o registro e use a aba Chat.'}
          </StyledPlaceholder>
        )}
      </StyledConversation>
    </StyledBody>
  );
};

export const PrecaturChatInboxPage = () => {
  const isPrecaturChatEnabled = useIsPrecaturChatEnabled();

  return (
    <PageCardLayout
      header={
        <PageCardHeader
          icon={<IconMessageCircle size={16} />}
          title="Bate-papos"
        />
      }
    >
      <PageTitle title="Bate-papos" />
      {isPrecaturChatEnabled ? (
        <PrecaturChatInbox />
      ) : (
        <StyledPlaceholder>
          O chat ainda não foi ativado neste workspace.
        </StyledPlaceholder>
      )}
    </PageCardLayout>
  );
};
