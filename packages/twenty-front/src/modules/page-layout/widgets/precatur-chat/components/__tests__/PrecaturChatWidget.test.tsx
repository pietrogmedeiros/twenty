import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';

import { PrecaturChatWidget } from '@/page-layout/widgets/precatur-chat/components/PrecaturChatWidget';
import { type PageLayoutWidget } from '@/page-layout/types/PageLayoutWidget';

jest.mock('@/precatur-chat/hooks/useIsPrecaturChatEnabled', () => ({
  useIsPrecaturChatEnabled: () => true,
}));
jest.mock('@/ui/layout/contexts/useTargetRecord', () => ({
  useTargetRecord: jest.fn(),
}));
jest.mock('@/object-metadata/hooks/useObjectMetadataItem', () => ({
  useObjectMetadataItem: () => ({
    objectMetadataItem: { labelSingular: 'Registro' },
  }),
}));
jest.mock('@/object-metadata/hooks/useObjectMetadataItems', () => ({
  useObjectMetadataItems: jest.fn(),
}));
jest.mock('@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue', () => ({
  useAtomFamilyStateValue: () => undefined,
}));
jest.mock('@/precatur-chat/hooks/usePrecaturChatThreadTarget', () => ({
  usePrecaturChatThreadTarget: jest.fn(),
}));
jest.mock('@/precatur-chat/components/PrecaturChatThread', () => ({
  PrecaturChatThread: ({
    targetObjectNameSingular,
    targetRecordId,
  }: {
    targetObjectNameSingular: string;
    targetRecordId: string;
  }) => <div>{`conversa ${targetObjectNameSingular} ${targetRecordId}`}</div>,
}));

const { useTargetRecord } = jest.requireMock(
  '@/ui/layout/contexts/useTargetRecord',
);
const { useObjectMetadataItems } = jest.requireMock(
  '@/object-metadata/hooks/useObjectMetadataItems',
);
const { usePrecaturChatThreadTarget } = jest.requireMock(
  '@/precatur-chat/hooks/usePrecaturChatThreadTarget',
);

const workspaceWith = (...names: string[]) => ({
  objectMetadataItems: names.map((nameSingular) => ({
    nameSingular,
    isActive: true,
  })),
});

const renderWidget = () =>
  render(
    <I18nProvider i18n={i18n}>
      <PrecaturChatWidget widget={{} as PageLayoutWidget} />
    </I18nProvider>,
  );

describe('PrecaturChatWidget', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    i18n.activate('en');
  });

  it('should use the deal conversation for a case record when the workspace has deals', () => {
    useTargetRecord.mockReturnValue({
      id: 'analise-1',
      targetObjectNameSingular: 'analiseJuridica',
    });
    useObjectMetadataItems.mockReturnValue(
      workspaceWith('analiseJuridica', 'negociacao'),
    );
    usePrecaturChatThreadTarget.mockReturnValue({
      targetObjectNameSingular: 'negociacao',
      targetRecordId: 'negocio-1',
      anchorLabel: 'Negócio 1',
      isAnchored: true,
      isResolving: false,
      hasSeveralDeals: false,
    });

    renderWidget();

    expect(screen.getByText('conversa negociacao negocio-1')).toBeVisible();
  });

  it('should keep the record conversation and skip the deal lookup when the workspace has no deal object', () => {
    useTargetRecord.mockReturnValue({
      id: 'precatorio-1',
      targetObjectNameSingular: 'precatorio',
    });
    useObjectMetadataItems.mockReturnValue(
      workspaceWith('precatorio', 'oportunidadeSalvador'),
    );

    renderWidget();

    expect(usePrecaturChatThreadTarget).not.toHaveBeenCalled();
    expect(screen.getByText('conversa precatorio precatorio-1')).toBeVisible();
  });

  it('should keep the record conversation for objects outside the case', () => {
    useTargetRecord.mockReturnValue({
      id: 'oportunidade-1',
      targetObjectNameSingular: 'oportunidadeSalvador',
    });
    useObjectMetadataItems.mockReturnValue(
      workspaceWith('oportunidadeSalvador'),
    );

    renderWidget();

    expect(usePrecaturChatThreadTarget).not.toHaveBeenCalled();
    expect(
      screen.getByText('conversa oportunidadeSalvador oportunidade-1'),
    ).toBeVisible();
  });
});
