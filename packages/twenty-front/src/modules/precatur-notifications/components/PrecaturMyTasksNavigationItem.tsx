import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { useListenToObjectRecordOperationBrowserEvent } from '@/browser-event/hooks/useListenToObjectRecordOperationBrowserEvent';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { type ObjectRecord } from '@/object-record/types/ObjectRecord';
import { PRECATUR_MY_TASKS_COUNT_LIMIT } from '@/precatur-notifications/constants/PrecaturMyTasksCountLimit';
import { PRECATUR_TASK_OPEN_STATUSES } from '@/precatur-notifications/constants/PrecaturTaskOpenStatuses';
import { useIsPrecaturChatEnabled } from '@/precatur-chat/hooks/useIsPrecaturChatEnabled';
import { buildPrecaturMyTasksPath } from '@/precatur-notifications/utils/buildPrecaturMyTasksPath';
import { NavigationDrawerItem } from '@/ui/navigation/navigation-drawer/components/NavigationDrawerItem';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { IconCheckbox } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// O contador anda sozinho: confere de novo a cada 2 min (tarefa que venceu
// agora, tarefa passada para mim ou fechada por outra pessoa)
const CLOCK_INTERVAL_IN_MS = 2 * 60 * 1000;

const StyledCountBadge = styled.span<{ hasOverdue: boolean }>`
  background: ${({ hasOverdue }) =>
    hasOverdue ? themeCssVariables.color.red : themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.inverted};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
  line-height: 16px;
  min-width: 16px;
  padding: 0 ${themeCssVariables.spacing[1]};
  text-align: center;
`;

type TaskDueRecord = ObjectRecord & { dueAt: string | null };

const getEndOfToday = (now: number) => {
  const endOfToday = new Date(now);

  endOfToday.setHours(23, 59, 59, 999);

  return endOfToday.toISOString();
};

// "Minhas tarefas" com contador, como o menu Tarefas do Bitrix: abertas que
// vencem hoje ou já venceram (vermelho quando tem atrasada). Tarefa não
// acende o chat, só o sino e este contador.
export const PrecaturMyTasksNavigationItem = () => {
  // Só nos workspaces da Precatur (onde o chat foi instalado)
  const isEnabled = useIsPrecaturChatEnabled();
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);

  if (!isEnabled || !isDefined(currentWorkspaceMember?.id)) {
    return null;
  }

  return (
    <PrecaturMyTasksNavigationItemContent
      workspaceMemberId={currentWorkspaceMember.id}
    />
  );
};

const PrecaturMyTasksNavigationItemContent = ({
  workspaceMemberId,
}: {
  workspaceMemberId: string;
}) => {
  const location = useLocation();
  const [now, setNow] = useState(() => Date.now());

  const endOfToday = getEndOfToday(now);

  const filter = useMemo(
    () => ({
      assigneeId: { eq: workspaceMemberId },
      status: { in: PRECATUR_TASK_OPEN_STATUSES },
      dueAt: { lte: endOfToday },
    }),
    [endOfToday, workspaceMemberId],
  );

  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: CoreObjectNameSingular.Task,
  });

  const { records, refetch } = useFindManyRecords<TaskDueRecord>({
    objectNameSingular: CoreObjectNameSingular.Task,
    filter,
    limit: PRECATUR_MY_TASKS_COUNT_LIMIT,
    recordGqlFields: { id: true, dueAt: true },
    fetchPolicy: 'cache-and-network',
  });

  useListenToObjectRecordOperationBrowserEvent({
    objectMetadataItemId: objectMetadataItem.id,
    onObjectRecordOperationBrowserEvent: () => {
      void refetch();
    },
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
      void refetch();
    }, CLOCK_INTERVAL_IN_MS);

    return () => clearInterval(interval);
  }, [refetch]);

  const count = records.length;
  const hasOverdue = records.some(
    (task) => isDefined(task.dueAt) && new Date(task.dueAt).getTime() < now,
  );
  const path = buildPrecaturMyTasksPath(workspaceMemberId);

  return (
    <NavigationDrawerItem
      label="Minhas tarefas"
      to={path}
      Icon={IconCheckbox}
      // O Twenty limpa o filtro da URL depois de aplicar: vale a página
      active={location.pathname.startsWith('/objects/tasks')}
      alwaysShowRightOptions={count > 0}
      rightOptions={
        count > 0 ? (
          <StyledCountBadge hasOverdue={hasOverdue}>
            {count >= PRECATUR_MY_TASKS_COUNT_LIMIT ? '99+' : count}
          </StyledCountBadge>
        ) : undefined
      }
    />
  );
};
