import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import { type ReactNode } from 'react';
import { FieldMetadataType } from 'twenty-shared/types';

import { EventRelationFieldDiffValues } from '@/activities/timeline-activities/rows/main-object/components/EventRelationFieldDiffValues';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';

jest.mock('@/object-record/hooks/useFindManyRecords', () => ({
  useFindManyRecords: jest.fn(),
}));

jest.mock('@/object-metadata/hooks/useObjectMetadataItem', () => ({
  useObjectMetadataItem: jest.fn(),
}));

// getObjectRecordIdentifier depends on label-identifier metadata; mocking it to
// echo the record name keeps these tests focused on the diff rendering logic.
jest.mock('@/object-metadata/utils/getObjectRecordIdentifier', () => ({
  getObjectRecordIdentifier: jest.fn(),
}));

const { useFindManyRecords } = jest.requireMock(
  '@/object-record/hooks/useFindManyRecords',
);
const { useObjectMetadataItem } = jest.requireMock(
  '@/object-metadata/hooks/useObjectMetadataItem',
);
const { getObjectRecordIdentifier } = jest.requireMock(
  '@/object-metadata/utils/getObjectRecordIdentifier',
);

const WORKSPACE_MEMBER_RECORDS = [
  { id: 'before-id', name: 'Tim A' },
  { id: 'after-id', name: 'Tim Apple' },
];

const relationFieldMetadataItem = {
  id: 'field-account-owner',
  name: 'accountOwner',
  type: FieldMetadataType.RELATION,
  relation: {
    targetObjectMetadata: { nameSingular: 'workspaceMember' },
  },
} as unknown as FieldMetadataItem;

const renderWithI18n = (node: ReactNode) =>
  render(<I18nProvider i18n={i18n}>{node}</I18nProvider>);

// The timeline shows the whole change inline, as "before → after" chips.
describe('EventRelationFieldDiffValues', () => {
  beforeEach(() => {
    useObjectMetadataItem.mockReturnValue({
      objectMetadataItem: { nameSingular: 'workspaceMember' },
    });
    useFindManyRecords.mockReturnValue({
      records: WORKSPACE_MEMBER_RECORDS,
      loading: false,
    });
    getObjectRecordIdentifier.mockImplementation(
      ({ record }: { record: { name: string } }) => ({ name: record.name }),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Regression test: clearing a relation must show "Empty" on the after side,
  // not the stale previous value as if nothing had changed.
  it('renders "before → Empty" when a relation is cleared', () => {
    const { container } = renderWithI18n(
      <EventRelationFieldDiffValues
        fieldDiff={{ before: { id: 'before-id' }, after: { id: null } }}
        fieldMetadataItem={relationFieldMetadataItem}
      />,
    );

    expect(container).toHaveTextContent('Tim A→Empty');
  });

  it('renders "Empty → after" when a relation is set from null', () => {
    const { container } = renderWithI18n(
      <EventRelationFieldDiffValues
        fieldDiff={{ before: { id: null }, after: { id: 'after-id' } }}
        fieldMetadataItem={relationFieldMetadataItem}
      />,
    );

    expect(container).toHaveTextContent('Empty→Tim Apple');
  });

  it('renders both names when a relation changes between two values', () => {
    const { container } = renderWithI18n(
      <EventRelationFieldDiffValues
        fieldDiff={{ before: { id: 'before-id' }, after: { id: 'after-id' } }}
        fieldMetadataItem={relationFieldMetadataItem}
      />,
    );

    expect(container).toHaveTextContent('Tim A→Tim Apple');
    expect(screen.queryByText('Empty')).not.toBeInTheDocument();
  });

  it('fetches both related records in a single query', () => {
    renderWithI18n(
      <EventRelationFieldDiffValues
        fieldDiff={{ before: { id: 'before-id' }, after: { id: 'after-id' } }}
        fieldMetadataItem={relationFieldMetadataItem}
      />,
    );

    expect(useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        filter: { id: { in: ['before-id', 'after-id'] } },
        skip: false,
      }),
    );
  });

  // While loading, the side that has a record is neither "Empty" (that would be
  // false) nor the raw id: it shows a neutral placeholder.
  it('shows a neutral placeholder while the record is loading', () => {
    useFindManyRecords.mockReturnValue({ records: [], loading: true });

    const { container } = renderWithI18n(
      <EventRelationFieldDiffValues
        fieldDiff={{ before: { id: null }, after: { id: 'after-id' } }}
        fieldMetadataItem={relationFieldMetadataItem}
      />,
    );

    expect(container).toHaveTextContent('Empty→…');
    expect(screen.getAllByText('Empty')).toHaveLength(1);
    expect(screen.getByTestId('relation-diff-loading')).toBeInTheDocument();
    expect(screen.queryByText('after-id')).not.toBeInTheDocument();
  });

  // Fallback branch: when the relation has no target object metadata, the
  // component skips the fetch and renders directly from the raw id.
  describe('without a relation target object metadata', () => {
    const fieldMetadataItemWithoutTarget = {
      id: 'field-account-owner',
      name: 'accountOwner',
      type: FieldMetadataType.RELATION,
    } as unknown as FieldMetadataItem;

    it('renders "Empty" on the cleared side', () => {
      const { container } = renderWithI18n(
        <EventRelationFieldDiffValues
          fieldDiff={{ before: { id: 'before-id' }, after: { id: null } }}
          fieldMetadataItem={fieldMetadataItemWithoutTarget}
        />,
      );

      expect(container).toHaveTextContent('before-id→Empty');
      expect(useFindManyRecords).not.toHaveBeenCalled();
    });

    it('renders the raw record id when set to a value', () => {
      const { container } = renderWithI18n(
        <EventRelationFieldDiffValues
          fieldDiff={{ before: { id: null }, after: { id: 'after-id' } }}
          fieldMetadataItem={fieldMetadataItemWithoutTarget}
        />,
      );

      expect(container).toHaveTextContent('Empty→after-id');
    });
  });
});
