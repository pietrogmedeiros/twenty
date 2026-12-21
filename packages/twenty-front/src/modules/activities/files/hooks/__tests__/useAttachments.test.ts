import { renderHook } from '@testing-library/react';

import {
  PRECATUR_ATTACHMENTS_QUERY_LIMIT,
  useAttachments,
} from '@/activities/files/hooks/useAttachments';

jest.mock('@/object-record/hooks/useFindManyRecords', () => ({
  useFindManyRecords: jest.fn(),
}));
jest.mock('@/workspace/hooks/useIsFeatureEnabled', () => ({
  useIsFeatureEnabled: jest.fn(),
}));

describe('useAttachments', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('fetches attachments correctly for a given targetableObject', () => {
    const mockAttachments = [
      { id: '1', name: 'Attachment 1' },
      { id: 2, name: 'Attachment 2' },
    ];
    const mockTargetableObject = {
      id: '1',
      targetObjectNameSingular: 'SomeObject',
    };

    const useFindManyRecordsMock = jest.requireMock(
      '@/object-record/hooks/useFindManyRecords',
    );
    const useIsFeatureEnabledMock = jest.requireMock(
      '@/workspace/hooks/useIsFeatureEnabled',
    );
    useFindManyRecordsMock.useFindManyRecords.mockReturnValue({
      records: mockAttachments,
    });
    useIsFeatureEnabledMock.useIsFeatureEnabled.mockReturnValue(false);

    const { result } = renderHook(() => useAttachments(mockTargetableObject));

    expect(result.current.attachments).toEqual(mockAttachments);
  });

  it('asks for every attachment of all targets in a single query', () => {
    const useFindManyRecordsMock = jest.requireMock(
      '@/object-record/hooks/useFindManyRecords',
    );
    useFindManyRecordsMock.useFindManyRecords.mockReturnValue({
      records: [],
    });

    renderHook(() =>
      useAttachments([
        { id: 'card', targetObjectNameSingular: 'negociacao' },
        { id: 'pasta', targetObjectNameSingular: 'precatorio' },
      ]),
    );

    // Precatur: o limite padrão (60) escondia os anexos mais antigos
    expect(useFindManyRecordsMock.useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: PRECATUR_ATTACHMENTS_QUERY_LIMIT,
        filter: {
          or: [
            { targetNegociacaoId: { eq: 'card' } },
            { targetPrecatorioId: { eq: 'pasta' } },
          ],
        },
      }),
    );
    expect(PRECATUR_ATTACHMENTS_QUERY_LIMIT).toBeGreaterThanOrEqual(1000);
  });

  it('handles case when there are no attachments', () => {
    const mockTargetableObject = {
      id: '1',
      targetObjectNameSingular: 'SomeObject',
    };

    const useFindManyRecordsMock = jest.requireMock(
      '@/object-record/hooks/useFindManyRecords',
    );
    const useIsFeatureEnabledMock = jest.requireMock(
      '@/workspace/hooks/useIsFeatureEnabled',
    );
    useFindManyRecordsMock.useFindManyRecords.mockReturnValue({ records: [] });
    useIsFeatureEnabledMock.useIsFeatureEnabled.mockReturnValue(false);

    const { result } = renderHook(() => useAttachments(mockTargetableObject));

    expect(result.current.attachments).toEqual([]);
  });
});
