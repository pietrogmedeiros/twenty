import { renderHook, waitFor } from '@testing-library/react';

import { useAttachments } from '@/activities/files/hooks/useAttachments';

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

  it('fetches the next pages until every attachment is loaded', async () => {
    const fetchMoreRecords = jest.fn().mockResolvedValue({});
    const useFindManyRecordsMock = jest.requireMock(
      '@/object-record/hooks/useFindManyRecords',
    );
    useFindManyRecordsMock.useFindManyRecords.mockReturnValue({
      records: [{ id: '1', name: 'Attachment 1' }],
      loading: false,
      hasNextPage: true,
      fetchMoreRecords,
    });

    const { result } = renderHook(() =>
      useAttachments({ id: '1', targetObjectNameSingular: 'SomeObject' }),
    );

    await waitFor(() => expect(fetchMoreRecords).toHaveBeenCalledTimes(1));
    expect(useFindManyRecordsMock.useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 200 }),
    );
    // Enquanto falta página, a aba não pode dizer que falta documento
    expect(result.current.loading).toBe(true);
  });

  it('stops loading when fetching the next page fails', async () => {
    const fetchMoreRecords = jest
      .fn()
      .mockResolvedValue({ error: new Error('boom') });
    const useFindManyRecordsMock = jest.requireMock(
      '@/object-record/hooks/useFindManyRecords',
    );
    useFindManyRecordsMock.useFindManyRecords.mockReturnValue({
      records: [{ id: '1', name: 'Attachment 1' }],
      loading: false,
      hasNextPage: true,
      fetchMoreRecords,
    });

    const { result } = renderHook(() =>
      useAttachments({ id: '1', targetObjectNameSingular: 'SomeObject' }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMoreRecords).toHaveBeenCalledTimes(1);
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
