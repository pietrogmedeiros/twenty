import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { formatPrecaturNotificationTime } from '@/precatur-notifications/utils/formatPrecaturNotificationTime';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';
import {
  IconArrowBackUp,
  IconBell,
  IconCheckbox,
  IconMessageCircle,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledPanel = styled.div`
  display: flex;
  flex-direction: column;
  max-height: 480px;
`;

const StyledHeader = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledHeaderTitle = styled.span`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.md};
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledLinkButton = styled.button`
  background: none;
  border: none;
  color: ${themeCssVariables.color.blue};
  cursor: pointer;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  padding: 0;

  &:disabled {
    color: ${themeCssVariables.font.color.light};
    cursor: default;
  }
`;

const StyledList = styled.div`
  overflow-y: auto;
`;

const StyledItem = styled.button<{ isUnread: boolean }>`
  align-items: flex-start;
  background: ${({ isUnread }) =>
    isUnread ? themeCssVariables.accent.quaternary : 'none'};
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

const StyledIcon = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.transparent.light};
  border-radius: ${themeCssVariables.border.radius.rounded};
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  flex-shrink: 0;
  height: 28px;
  justify-content: center;
  width: 28px;
`;

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const StyledTitle = styled.span<{ isUnread: boolean }>`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${({ isUnread }) =>
    isUnread
      ? themeCssVariables.font.weight.semiBold
      : themeCssVariables.font.weight.regular};
`;

const StyledText = styled.span`
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: ${themeCssVariables.font.color.tertiary};
  display: -webkit-box;
  font-size: ${themeCssVariables.font.size.sm};
  overflow: hidden;
  word-break: break-word;
`;

const StyledTime = styled.span`
  color: ${themeCssVariables.font.color.light};
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledUnreadDot = styled.span`
  background: ${themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.rounded};
  flex-shrink: 0;
  height: 8px;
  margin-top: ${themeCssVariables.spacing[1]};
  width: 8px;
`;

const StyledEmpty = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[6]} ${themeCssVariables.spacing[3]};
  text-align: center;
`;

const getNotificationIcon = (tipo: string | null) => {
  switch (tipo) {
    case 'MENCAO':
      return IconMessageCircle;
    case 'RESPOSTA':
      return IconArrowBackUp;
    case 'TAREFA_ATRIBUIDA':
    case 'TAREFA_PRAZO':
    case 'TAREFA_ATRASADA':
      return IconCheckbox;
    default:
      return IconBell;
  }
};

type PrecaturNotificationPanelProps = {
  notifications: PrecaturNotification[];
  unreadCount: number;
  onOpen: (notification: PrecaturNotification) => void;
  onMarkAllAsRead: () => void;
};

export const PrecaturNotificationPanel = ({
  notifications,
  unreadCount,
  onOpen,
  onMarkAllAsRead,
}: PrecaturNotificationPanelProps) => {
  const now = new Date();

  return (
    <StyledPanel>
      <StyledHeader>
        <StyledHeaderTitle>Notificações</StyledHeaderTitle>
        <StyledLinkButton
          type="button"
          disabled={unreadCount === 0}
          onClick={onMarkAllAsRead}
        >
          Marcar todas como lidas
        </StyledLinkButton>
      </StyledHeader>
      <StyledList>
        {notifications.length === 0 ? (
          <StyledEmpty>Nenhuma notificação por aqui.</StyledEmpty>
        ) : (
          notifications.map((notification) => {
            const isUnread = !isDefined(notification.lidaEm);
            const NotificationIcon = getNotificationIcon(notification.tipo);

            return (
              <StyledItem
                key={notification.id}
                type="button"
                isUnread={isUnread}
                onClick={() => onOpen(notification)}
              >
                <StyledIcon>
                  <NotificationIcon size={16} />
                </StyledIcon>
                <StyledContent>
                  <StyledTitle isUnread={isUnread}>
                    {notification.titulo ?? 'Notificação'}
                  </StyledTitle>
                  {isDefined(notification.texto) &&
                    notification.texto.length > 0 && (
                      <StyledText>{notification.texto}</StyledText>
                    )}
                  <StyledTime>
                    {formatPrecaturNotificationTime(
                      notification.createdAt,
                      now,
                    )}
                  </StyledTime>
                </StyledContent>
                {isUnread && <StyledUnreadDot />}
              </StyledItem>
            );
          })
        )}
      </StyledList>
    </StyledPanel>
  );
};
