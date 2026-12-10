import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturJuridicoCommercialLossService } from 'src/modules/precatur-juridico/services/precatur-juridico-commercial-loss.service';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';

const WORKSPACE_ID = 'workspace-id';
const MEMBER = {
  id: 'member-id',
  name: { firstName: 'Ana', lastName: 'Closer' },
};

const buildAnalysis = (
  overrides: Partial<PrecaturJuridicoAnalysis> = {},
): PrecaturJuridicoAnalysis => ({
  id: 'analysis-id',
  name: 'Análise',
  status: 'APROVADO',
  precatorioId: null,
  negociacaoId: 'deal-id',
  createdAt: '2026-12-01T12:00:00.000Z',
  advogadoResponsavelId: 'lawyer-id',
  ...overrides,
});

const setup = ({
  analysis,
  deal = {},
  dealUpdate = jest.fn().mockResolvedValue(undefined),
}: {
  analysis: PrecaturJuridicoAnalysis | null;
  deal?: Partial<PrecaturJuridicoDeal>;
  dealUpdate?: jest.Mock;
}) => {
  const repositories = {
    negociacao: {
      findOne: jest.fn().mockResolvedValue({
        id: 'deal-id',
        name: 'Negócio',
        status: 'PERDIDO',
        precatorioId: null,
        decisaoJuridica: 'APROVADO',
        recuperado: null,
        ...deal,
      }),
      update: dealUpdate,
    },
    analiseJuridica: {
      find: jest.fn().mockResolvedValue(analysis ? [analysis] : []),
      update: jest.fn().mockResolvedValue(undefined),
    },
    workspaceMember: { findOne: jest.fn().mockResolvedValue(MEMBER) },
  };
  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;
  const chat = { post: jest.fn().mockResolvedValue(undefined) };
  const service = new PrecaturJuridicoCommercialLossService(
    globalWorkspaceOrmManager,
    chat as unknown as PrecaturChatSystemMessageService,
  );

  return { service, repositories, chat };
};

const ACTOR = expect.objectContaining({
  workspaceMemberId: 'member-id',
  name: 'Ana Closer',
});

describe('PrecaturJuridicoCommercialLossService', () => {
  describe('parkAnalysisOnDealLost', () => {
    it('should move an approved analysis to Perdido no comercial, keeping its stage', async () => {
      const { service, repositories, chat } = setup({
        analysis: buildAnalysis(),
      });

      await service.parkAnalysisOnDealLost(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id' },
        {
          status: 'PERDIDO_COMERCIAL',
          etapaAntesPerdaComercial: 'APROVADO',
          updatedBy: ACTOR,
        },
      );
      // A decisão do negócio continua a mesma
      expect(repositories.negociacao.update).not.toHaveBeenCalled();
      expect(chat.post).toHaveBeenCalledWith(
        expect.objectContaining({
          targetRecordId: 'deal-id',
          mentionedMembers: [MEMBER],
          text: expect.stringContaining('estava em Aprovado'),
        }),
      );
    });

    it('should leave a rejected analysis alone (the jurídico sent the deal to Perdido)', async () => {
      const { service, repositories, chat } = setup({
        analysis: buildAnalysis({ status: 'REPROVADO' }),
      });

      await service.parkAnalysisOnDealLost(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
      expect(chat.post).not.toHaveBeenCalled();
    });

    it('should not overwrite the stored stage of an analysis already parked', async () => {
      const { service, repositories } = setup({
        analysis: buildAnalysis({
          status: 'PERDIDO_COMERCIAL',
          etapaAntesPerdaComercial: 'DUE',
        }),
      });

      await service.parkAnalysisOnDealLost(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });

    it('should do nothing for a deal without analysis', async () => {
      const { service, repositories } = setup({ analysis: null });

      await service.parkAnalysisOnDealLost(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });
  });

  describe('restoreAnalysisOnDealRecovered', () => {
    it('should bring the analysis back to its stage and tag the deal as recovered', async () => {
      const { service, repositories, chat } = setup({
        analysis: buildAnalysis({
          status: 'PERDIDO_COMERCIAL',
          etapaAntesPerdaComercial: 'COM_RESSALVAS',
        }),
      });

      await service.restoreAnalysisOnDealRecovered(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: 'deal-id' },
        { recuperado: ['RECUPERADO'], updatedBy: ACTOR },
      );
      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id' },
        {
          status: 'COM_RESSALVAS',
          etapaAntesPerdaComercial: null,
          updatedBy: ACTOR,
        },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: 'deal-id' },
        { decisaoJuridica: 'COM_RESSALVAS', updatedBy: ACTOR },
      );
      expect(chat.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining('voltou para Com ressalvas'),
        }),
      );
    });

    it('should tag a recovered deal without analysis and not add the tag twice', async () => {
      const { service, repositories } = setup({
        analysis: null,
        deal: { recuperado: null },
      });

      await service.restoreAnalysisOnDealRecovered(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: 'deal-id' },
        { recuperado: ['RECUPERADO'], updatedBy: ACTOR },
      );

      const tagged = setup({
        analysis: null,
        deal: { recuperado: ['RECUPERADO'] },
      });

      await tagged.service.restoreAnalysisOnDealRecovered(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(tagged.repositories.negociacao.update).not.toHaveBeenCalled();
    });

    it('should still restore the analysis when the tag cannot be written', async () => {
      const dealUpdate = jest
        .fn()
        .mockRejectedValueOnce(new Error('invalid option RECUPERADO'))
        .mockResolvedValue(undefined);
      const { service, repositories } = setup({
        analysis: buildAnalysis({
          status: 'PERDIDO_COMERCIAL',
          etapaAntesPerdaComercial: 'DUE',
        }),
        dealUpdate,
      });

      await service.restoreAnalysisOnDealRecovered(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id' },
        expect.objectContaining({ status: 'DUE' }),
      );
      expect(dealUpdate).toHaveBeenLastCalledWith(
        { id: 'deal-id' },
        { decisaoJuridica: 'AGUARDANDO_DUE', updatedBy: ACTOR },
      );
    });

    it('should leave a reopened rejected analysis to the Jurídico mirror', async () => {
      const { service, repositories } = setup({
        analysis: buildAnalysis({ status: 'REPROVADO' }),
      });

      await service.restoreAnalysisOnDealRecovered(
        WORKSPACE_ID,
        'deal-id',
        'member-id',
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });
  });
});
