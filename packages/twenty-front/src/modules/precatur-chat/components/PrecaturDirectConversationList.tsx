import { type PrecaturDirectConversation } from '@/precatur-chat/types/PrecaturDirectChat';
import { formatPrecaturChatListDate } from '@/precatur-chat/utils/formatPrecaturChatDay';
import { getPrecaturChatMemberName } from '@/precatur-chat/utils/getPrecaturChatMemberName';
import { type PartialWorkspaceMember } from '@/settings/roles/types/RoleWithPartialMembers';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';
import { Avatar } from 'twenty-ui/data-display';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledSectionLabel = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]}
    ${themeCssVariables.spacing[1]};
  text-transform: uppercase;
`;

const StyledItem = styled.button<{ isSelected: boolean }>`
  align-items: center;
  background: ${({ isSelected }) =>
    isSelected ? themeCssVariables.accent.quaternary : 'none'};
  border: none;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  cursor: pointer;
  display: flex;
  font-family: inherit;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
  text-align: left;
  width: 100%;

  &:hover {
    background: ${themeCssVariables.background.transparent.lighter};
  }
`;

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const StyledTopLine = styled.div`
  align-items: baseline;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledName = styled.span<{ isUnread: boolean }>`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.md};
  font-weight: ${({ isUnread }) =>
    isUnread
      ? themeCssVariables.font.weight.semiBold
      : themeCssVariables.font.weight.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledDate = styled.span`
  color: ${themeCssVariables.font.color.light};
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledBottomLine = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledPreview = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledUnread = styled.span`
  background: ${themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.inverted};
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.xs};
  line-height: 18px;
  min-width: 18px;
  padding: 0 ${themeCssVariables.spacing[1]};
  text-align: center;
`;

type PrecaturDirectConversationListProps = {
  conversations: PrecaturDirectConversation[];
  workspaceMembersById: Map<string, PartialWorkspaceMember>;
  currentWorkspaceMemberId: string | undefined;
  selectedOtherMemberId: string | null;
  onSelect: (otherMemberId: string) => void;
};

// Conversas diretas no topo da caixa Bate-papos
export const PrecaturDirectConversationList = ({
  conversations,
  workspaceMembersById,
  currentWorkspaceMemberId,
  selectedOtherMemberId,
  onSelect,
}: PrecaturDirectConversationListProps) => {
  if (conversations.length === 0) {
    return null;
  }

  return (
    <>
      <StyledSectionLabel>Conversas diretas</StyledSectionLabel>
      {conversations.map((conversation) => {
        const otherMember = workspaceMembersById.get(
          conversation.otherMemberId,
        );
        const name = isDefined(otherMember)
          ? getPrecaturChatMemberName(otherMember)
          : 'Pessoa removida';
        const prefix =
          conversation.lastMessageAuthorId === currentWorkspaceMemberId
            ? 'Você: '
            : '';

        return (
          <StyledItem
            key={conversation.id}
            type="button"
            isSelected={conversation.otherMemberId === selectedOtherMemberId}
            onClick={() => onSelect(conversation.otherMemberId)}
          >
            <Avatar
              avatarUrl={otherMember?.avatarUrl}
              placeholder={name}
              placeholderColorSeed={conversation.otherMemberId}
              type="rounded"
              size="md"
            />
            <StyledContent>
              <StyledTopLine>
                <StyledName isUnread={conversation.unreadCount > 0}>
                  {name}
                </StyledName>
                {isDefined(conversation.lastMessageAt) && (
                  <StyledDate>
                    {formatPrecaturChatListDate(
                      new Date(conversation.lastMessageAt),
                    )}
                  </StyledDate>
                )}
              </StyledTopLine>
              <StyledBottomLine>
                <StyledPreview>
                  {prefix}
                  {conversation.lastMessagePreview ?? ''}
                </StyledPreview>
                {conversation.unreadCount > 0 && (
                  <StyledUnread>{conversation.unreadCount}</StyledUnread>
                )}
              </StyledBottomLine>
            </StyledContent>
          </StyledItem>
        );
      })}
      <StyledSectionLabel>Registros</StyledSectionLabel>
    </>
  );
};
