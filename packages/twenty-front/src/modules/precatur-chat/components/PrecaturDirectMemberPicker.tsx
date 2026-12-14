import { getPrecaturChatMemberName } from '@/precatur-chat/utils/getPrecaturChatMemberName';
import { normalizePrecaturChatSearchText } from '@/precatur-chat/utils/normalizePrecaturChatSearchText';
import { type PartialWorkspaceMember } from '@/settings/roles/types/RoleWithPartialMembers';
import { styled } from '@linaria/react';
import { Avatar } from 'twenty-ui/data-display';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledMemberItem = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.primary};
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
  text-align: left;
  width: 100%;

  &:hover {
    background: ${themeCssVariables.background.transparent.lighter};
  }
`;

const StyledEmpty = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[4]};
  text-align: center;
`;

type PrecaturDirectMemberPickerProps = {
  workspaceMembers: PartialWorkspaceMember[];
  currentWorkspaceMemberId: string | undefined;
  searchText: string;
  onPick: (workspaceMemberId: string) => void;
};

// "Nova conversa": escolher a pessoa (todas do CRM, menos eu)
export const PrecaturDirectMemberPicker = ({
  workspaceMembers,
  currentWorkspaceMemberId,
  searchText,
  onPick,
}: PrecaturDirectMemberPickerProps) => {
  const pickableMembers = workspaceMembers
    .filter(
      (workspaceMember) =>
        workspaceMember.id !== currentWorkspaceMemberId &&
        normalizePrecaturChatSearchText(
          getPrecaturChatMemberName(workspaceMember),
        ).includes(normalizePrecaturChatSearchText(searchText)),
    )
    .sort((memberA, memberB) =>
      getPrecaturChatMemberName(memberA).localeCompare(
        getPrecaturChatMemberName(memberB),
        'pt-BR',
      ),
    );

  if (pickableMembers.length === 0) {
    return <StyledEmpty>Ninguém encontrado.</StyledEmpty>;
  }

  return (
    <>
      {pickableMembers.map((workspaceMember) => (
        <StyledMemberItem
          key={workspaceMember.id}
          type="button"
          onClick={() => onPick(workspaceMember.id)}
        >
          <Avatar
            avatarUrl={workspaceMember.avatarUrl}
            placeholder={getPrecaturChatMemberName(workspaceMember)}
            placeholderColorSeed={workspaceMember.id}
            type="rounded"
            size="md"
          />
          {getPrecaturChatMemberName(workspaceMember)}
        </StyledMemberItem>
      ))}
    </>
  );
};
