import { renderHook } from '@testing-library/react';

import { usePrecaturMissingRequiredFields } from '@/precatur-stage-rules/hooks/usePrecaturMissingRequiredFields';

jest.mock('@/object-record/hooks/useFindManyRecords', () => ({
  useFindManyRecords: jest.fn(),
}));
jest.mock('@/object-metadata/hooks/useObjectMetadataItem', () => ({
  useObjectMetadataItem: jest.fn(),
}));
jest.mock(
  '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled',
  () => ({
    useIsPrecaturStageRulesEnabled: jest.fn(),
  }),
);
jest.mock('@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue', () => ({
  useAtomFamilyStateValue: jest.fn(),
}));

const { useFindManyRecords } = jest.requireMock(
  '@/object-record/hooks/useFindManyRecords',
);
const { useObjectMetadataItem } = jest.requireMock(
  '@/object-metadata/hooks/useObjectMetadataItem',
);
const { useIsPrecaturStageRulesEnabled } = jest.requireMock(
  '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled',
);
const { useAtomFamilyStateValue } = jest.requireMock(
  '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue',
);

describe('usePrecaturMissingRequiredFields', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useObjectMetadataItem.mockReturnValue({
      objectMetadataItem: { fields: [] },
    });
    useAtomFamilyStateValue.mockReturnValue({ id: 'record-id' });
    useFindManyRecords.mockReturnValue({ records: [], loading: false });
  });

  it('should query the stage rules when the workspace has them', () => {
    useIsPrecaturStageRulesEnabled.mockReturnValue(true);

    renderHook(() =>
      usePrecaturMissingRequiredFields({
        objectNameSingular: 'negociacao',
        recordId: 'record-id',
      }),
    );

    expect(useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        objectNameSingular: 'regraEtapa',
        skip: false,
      }),
    );
  });

  it('should not reference the stage rule object when the workspace does not have it', () => {
    useIsPrecaturStageRulesEnabled.mockReturnValue(false);

    const { result } = renderHook(() =>
      usePrecaturMissingRequiredFields({
        objectNameSingular: 'oportunidadeSalvador',
        recordId: 'record-id',
      }),
    );

    expect(useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        objectNameSingular: 'oportunidadeSalvador',
        skip: true,
      }),
    );
    expect(result.current.size).toBe(0);
  });
});
