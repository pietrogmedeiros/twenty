import { isDefined } from 'twenty-shared/utils';

const ALERT_TEXT_LIMIT = 160;

// Texto curto para o balão e o pop-up (o texto inteiro fica no sino)
export const truncatePrecaturNotificationText = (
  text: string | null,
): string => {
  if (!isDefined(text)) {
    return '';
  }

  const singleLineText = text.replace(/\s+/g, ' ').trim();

  return singleLineText.length > ALERT_TEXT_LIMIT
    ? `${singleLineText.slice(0, ALERT_TEXT_LIMIT - 1).trimEnd()}…`
    : singleLineText;
};
