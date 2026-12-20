import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { precaturNotificationAlertPreferencesState } from '@/precatur-notifications/states/precaturNotificationAlertPreferencesState';
import { type PrecaturNotificationAlertPreferences } from '@/precatur-notifications/types/PrecaturNotificationAlertPreferences';
import { parsePrecaturNotificationAlertPreferences } from '@/precatur-notifications/utils/parsePrecaturNotificationAlertPreferences';
import { useAtomState } from '@/ui/utilities/state/jotai/hooks/useAtomState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useCallback, useMemo } from 'react';
import { isDefined } from 'twenty-shared/utils';

const toRecord = (value: unknown): Record<string, unknown> =>
  isDefined(value) && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

// Som e pop-up da pessoa logada (não do navegador)
export const usePrecaturNotificationAlertPreferences = () => {
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const workspaceMemberId = currentWorkspaceMember?.id;
  const [
    precaturNotificationAlertPreferences,
    setPrecaturNotificationAlertPreferences,
  ] = useAtomState(precaturNotificationAlertPreferencesState);

  const storedPreferences = isDefined(workspaceMemberId)
    ? toRecord(precaturNotificationAlertPreferences)[workspaceMemberId]
    : undefined;
  const { isSoundEnabled, isDesktopEnabled } =
    parsePrecaturNotificationAlertPreferences(storedPreferences);
  const preferences = useMemo(
    () => ({ isSoundEnabled, isDesktopEnabled }),
    [isDesktopEnabled, isSoundEnabled],
  );

  const updatePreferences = useCallback(
    (changes: Partial<PrecaturNotificationAlertPreferences>) => {
      if (!isDefined(workspaceMemberId)) {
        return;
      }

      setPrecaturNotificationAlertPreferences((previous) => {
        const previousByMember = toRecord(previous);

        return {
          ...previousByMember,
          [workspaceMemberId]: {
            ...parsePrecaturNotificationAlertPreferences(
              previousByMember[workspaceMemberId],
            ),
            ...changes,
          },
        };
      });
    },
    [setPrecaturNotificationAlertPreferences, workspaceMemberId],
  );

  return { preferences, updatePreferences };
};
