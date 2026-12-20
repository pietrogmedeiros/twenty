import { isPrecaturStageRuleMissingFieldsError } from '@/precatur-stage-move/utils/isPrecaturStageRuleMissingFieldsError';

describe('isPrecaturStageRuleMissingFieldsError', () => {
  it('should spot the stage rule refusal in the GraphQL errors', () => {
    expect(
      isPrecaturStageRuleMissingFieldsError({
        message: 'Bad user input',
        errors: [
          {
            message: 'Missing required fields for stage FECHADO: Valor Cedente',
            extensions: {
              userFriendlyMessage:
                'Para mover para "Fechado", falta: Valor Cedente.',
            },
          },
        ],
      }),
    ).toBe(true);
  });

  it('should spot it by the user friendly message alone', () => {
    expect(
      isPrecaturStageRuleMissingFieldsError({
        errors: [
          {
            message: 'x',
            extensions: {
              userFriendlyMessage: 'Para mover para "Due", falta: documento X.',
            },
          },
        ],
      }),
    ).toBe(true);
  });

  it('should read a lingui message descriptor too', () => {
    expect(
      isPrecaturStageRuleMissingFieldsError({
        errors: [
          {
            message: 'x',
            extensions: {
              userFriendlyMessage: {
                id: 'abc',
                message:
                  'Para mover para "{stageLabel}", falta: {fieldLabels}.',
              },
            },
          },
        ],
      }),
    ).toBe(true);
  });

  it('should leave the other refusals alone', () => {
    expect(
      isPrecaturStageRuleMissingFieldsError({
        errors: [
          {
            message:
              'Aguardando o jurídico: o negócio passa por "Jurídico" e só avança depois.',
          },
        ],
      }),
    ).toBe(false);
    expect(isPrecaturStageRuleMissingFieldsError(new Error('Network'))).toBe(
      false,
    );
    expect(isPrecaturStageRuleMissingFieldsError(null)).toBe(false);
  });
});
