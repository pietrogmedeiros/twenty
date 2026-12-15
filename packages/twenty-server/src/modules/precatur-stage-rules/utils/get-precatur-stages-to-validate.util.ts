import { isDefined } from 'twenty-shared/utils';

type StageOption = { value: string; position: number };

// Etapas cujas regras valem para a mudança current → target.
// entryOnlyStages: etapas cobradas só quando são o destino (em qualquer
// direção, inclusive o registro nascendo nela) e nunca acumuladas no caminho.
// isCreate: o registro está nascendo; currentValue é a primeira etapa.
export const getPrecaturStagesToValidate = ({
  options,
  currentValue,
  targetValue,
  outcomeStages,
  entryOnlyStages = [],
  isCreate = false,
}: {
  options: StageOption[];
  currentValue: string | null | undefined;
  targetValue: string;
  outcomeStages: readonly string[];
  entryOnlyStages?: readonly string[];
  isCreate?: boolean;
}): string[] => {
  const targetOption = options.find((option) => option.value === targetValue);

  if (!isDefined(targetOption)) {
    return [];
  }

  // Entrar na etapa (de qualquer lugar, ou nascendo nela) cobra a regra dela
  if (entryOnlyStages.includes(targetValue)) {
    return isCreate || currentValue !== targetValue ? [targetValue] : [];
  }

  if (currentValue === targetValue) {
    return [];
  }

  if (outcomeStages.includes(targetValue)) {
    return [targetValue];
  }

  if (isDefined(currentValue) && outcomeStages.includes(currentValue)) {
    return [targetValue];
  }

  const currentPosition =
    options.find((option) => option.value === currentValue)?.position ??
    -Infinity;

  // Voltar é sempre permitido
  if (targetOption.position <= currentPosition) {
    return [];
  }

  // Pular etapas não dribla a regra: acumula as etapas atravessadas (menos as
  // de desfecho e as que só valem na entrada)
  return options
    .filter(
      (option) =>
        option.position > currentPosition &&
        option.position <= targetOption.position &&
        !outcomeStages.includes(option.value) &&
        !entryOnlyStages.includes(option.value),
    )
    .map((option) => option.value);
};
