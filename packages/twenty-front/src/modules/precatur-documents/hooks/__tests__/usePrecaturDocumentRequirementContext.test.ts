import { renderHook } from '@testing-library/react';

import { usePrecaturDocumentRequirementContext } from '@/precatur-documents/hooks/usePrecaturDocumentRequirementContext';

jest.mock('@/object-record/hooks/useFindManyRecords', () => ({
  useFindManyRecords: jest.fn(),
}));
jest.mock('@/object-metadata/hooks/useObjectMetadataItems', () => ({
  useObjectMetadataItems: jest.fn(),
}));
jest.mock('@/object-record/hooks/useObjectPermissions', () => ({
  useObjectPermissions: jest.fn(),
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
const { useObjectMetadataItems } = jest.requireMock(
  '@/object-metadata/hooks/useObjectMetadataItems',
);
const { useObjectPermissions } = jest.requireMock(
  '@/object-record/hooks/useObjectPermissions',
);
const { useIsPrecaturStageRulesEnabled } = jest.requireMock(
  '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled',
);
const { useAtomFamilyStateValue } = jest.requireMock(
  '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue',
);

const objectMetadata = (nameSingular: string) => ({
  id: `${nameSingular}-id`,
  nameSingular,
  isActive: true,
  fields: [],
});

describe('usePrecaturDocumentRequirementContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useIsPrecaturStageRulesEnabled.mockReturnValue(true);
    useObjectPermissions.mockReturnValue({
      objectPermissionsByObjectMetadataId: {},
    });
    useAtomFamilyStateValue.mockReturnValue({ id: 'record-id' });
    useFindManyRecords.mockReturnValue({ records: [], loading: false });
  });

  // Filial Salvador: tem regras de etapa, mas não tem Negociação nem Análise
  it('should only query objects that exist in the workspace', () => {
    useObjectMetadataItems.mockReturnValue({
      objectMetadataItems: [
        objectMetadata('oportunidadeSalvador'),
        objectMetadata('regraEtapa'),
      ],
    });

    const { result } = renderHook(() =>
      usePrecaturDocumentRequirementContext({
        id: 'record-id',
        targetObjectNameSingular: 'oportunidadeSalvador',
      }),
    );

    const queriedObjects = useFindManyRecords.mock.calls.map(
      ([options]: [{ objectNameSingular: string }]) =>
        options.objectNameSingular,
    );

    expect(queriedObjects.length).toBeGreaterThan(0);
    expect(
      queriedObjects.every((name: string) =>
        ['oportunidadeSalvador', 'regraEtapa'].includes(name),
      ),
    ).toBe(true);
    expect(
      useFindManyRecords.mock.calls.every(
        ([options]: [{ skip: boolean }]) => options.skip,
      ),
    ).toBe(true);
    expect(result.current.isReady).toBe(false);
    expect(result.current.linkedTargets).toEqual([]);
  });
});
