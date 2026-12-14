import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturJuridicoService } from 'src/modules/precatur-juridico/services/precatur-juridico.service';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { type PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

// Imita o In(...) do typeorm (FindOperator com .value) e a igualdade simples
const matchesWhere = (
  record: Record<string, unknown>,
  where: Record<string, unknown>,
) =>
  Object.entries(where).every(([key, expected]) =>
    typeof expected === 'object' &&
    expected !== null &&
    Array.isArray((expected as { value?: unknown }).value)
      ? (expected as { value: unknown[] }).value.includes(record[key])
      : record[key] === expected,
  );

const WORKSPACE_ID = 'workspace-id';

// Sem ninguém por trás da mudança, a automação grava como Sistema (nunca
// herda o autor anterior do registro)
const SYSTEM_ACTOR = {
  source: 'SYSTEM',
  workspaceMemberId: null,
  name: 'Sistema',
  context: {},
};

const DEAL: PrecaturJuridicoDeal = {
  id: 'deal-id',
  name: 'Negociação — MARILZA',
  status: 'JURIDICO_NO_PIPELINE',
  precatorioId: 'precatorio-id',
  decisaoJuridica: null,
};

const buildAnalysis = (
  overrides: Partial<PrecaturJuridicoAnalysis> = {},
): PrecaturJuridicoAnalysis => ({
  id: 'analysis-id',
  name: 'Análise',
  status: 'EM_ANALISE',
  precatorioId: 'precatorio-id',
  negociacaoId: 'deal-id',
  createdAt: '2026-10-01T12:00:00.000Z',
  ...overrides,
});

const setup = ({
  analysesByDeal = [],
  orphanAnalyses = [],
}: {
  analysesByDeal?: PrecaturJuridicoAnalysis[];
  orphanAnalyses?: PrecaturJuridicoAnalysis[];
}) => {
  const repositories = {
    negociacao: {
      findOne: jest.fn().mockResolvedValue(DEAL),
      find: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(undefined),
    },
    workspaceMember: {
      findOne: jest.fn().mockResolvedValue({
        id: 'closer-id',
        name: { firstName: 'Ana', lastName: 'Closer' },
      }),
    },
    analiseJuridica: {
      findOne: jest.fn().mockResolvedValue(
        buildAnalysis({
          status: 'PRE_ANALISE_FINALIZADA',
          calculoAtualizadoValor: {
            amountMicros: 250_000_000_000,
            currencyCode: 'BRL',
          },
          desagioAplicado: 40,
        }),
      ),
      find: jest.fn(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          'negociacaoId' in where && where.negociacaoId === DEAL.id
            ? analysesByDeal
            : 'status' in where
              ? [...analysesByDeal, ...orphanAnalyses].filter((analysis) =>
                  matchesWhere(analysis, where),
                )
              : orphanAnalyses,
        ),
      ),
      update: jest.fn().mockResolvedValue(undefined),
      save: jest.fn().mockResolvedValue(undefined),
    },
    direitoCreditorio: { findOne: jest.fn().mockResolvedValue(null) },
    mensagemChat: { update: jest.fn().mockResolvedValue(undefined) },
  };

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  const chatMessageService = { post: jest.fn().mockResolvedValue(undefined) };
  const validator = {
    validateStageChange: jest.fn().mockResolvedValue(undefined),
  };

  return {
    service: new PrecaturJuridicoService(
      globalWorkspaceOrmManager,
      chatMessageService as unknown as PrecaturChatSystemMessageService,
      validator as unknown as PrecaturStageRuleValidatorService,
    ),
    repositories,
    chatMessageService,
    globalWorkspaceOrmManager,
    validator,
  };
};

describe('PrecaturJuridicoService', () => {
  describe('mirrorDealToJuridico', () => {
    it('should open a pending analysis linked to the deal and its precatório', async () => {
      const { service, repositories } = setup({});

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.analiseJuridica.save).toHaveBeenCalledWith({
        createdBy: expect.objectContaining({ source: 'SYSTEM' }),
        updatedBy: expect.objectContaining({ source: 'SYSTEM' }),
        name: DEAL.name,
        status: 'PRE_ANALISE_AUTOMATICA',
        negociacaoId: DEAL.id,
        precatorioId: DEAL.precatorioId,
      });
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'AGUARDANDO', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should reopen a rejected analysis instead of duplicating it', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [buildAnalysis({ status: 'REPROVADO' })],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.analiseJuridica.save).not.toHaveBeenCalled();
      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id' },
        {
          negociacaoId: DEAL.id,
          status: 'PRE_ANALISE_AUTOMATICA',
          updatedBy: SYSTEM_ACTOR,
        },
      );
    });

    it('should keep an approved analysis valid when the deal comes back', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [buildAnalysis({ status: 'APROVADO' })],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'APROVADO', updatedBy: SYSTEM_ACTOR },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { advogadoJuridicoId: null, updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should still mirror the decision when the workspace lacks the lawyer field', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [buildAnalysis({ status: 'APROVADO' })],
      });

      repositories.negociacao.update.mockImplementation(
        (_where: unknown, data: Record<string, unknown>) =>
          'advogadoJuridicoId' in data
            ? Promise.reject(
                new Error(
                  'Field metadata for field "advogadoJuridicoId" is missing',
                ),
              )
            : Promise.resolve(undefined),
      );

      await expect(
        service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id),
      ).resolves.toBeUndefined();
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'APROVADO', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should show on the deal the lawyer already set on the analysis', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [
          buildAnalysis({
            status: 'PRE_ANALISE_AUTOMATICA',
            advogadoResponsavelId: 'lawyer-id',
          }),
        ],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'AGUARDANDO', updatedBy: SYSTEM_ACTOR },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { advogadoJuridicoId: 'lawyer-id', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should adopt an analysis imported only under the precatório', async () => {
      const { service, repositories } = setup({
        orphanAnalyses: [
          buildAnalysis({ id: 'imported-id', negociacaoId: null }),
        ],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.analiseJuridica.save).not.toHaveBeenCalled();
      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'imported-id' },
        {
          negociacaoId: DEAL.id,
          status: 'EM_ANALISE',
          updatedBy: SYSTEM_ACTOR,
        },
      );
    });

    it('should not inherit the final decision of another case analysis', async () => {
      const { service, repositories } = setup({
        orphanAnalyses: [
          buildAnalysis({
            id: 'imported-id',
            negociacaoId: null,
            status: 'APROVADO',
          }),
        ],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'imported-id' },
        {
          negociacaoId: DEAL.id,
          status: 'PRE_ANALISE_AUTOMATICA',
          updatedBy: SYSTEM_ACTOR,
        },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'AGUARDANDO', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should bring the adopted analysis conversation into the deal conversation', async () => {
      const { service, repositories } = setup({
        orphanAnalyses: [
          buildAnalysis({ id: 'imported-id', negociacaoId: null }),
        ],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.mensagemChat.update).toHaveBeenCalledWith(
        {
          targetObjectNameSingular: 'analiseJuridica',
          targetRecordId: 'imported-id',
        },
        expect.objectContaining({
          targetObjectNameSingular: 'negociacao',
          targetRecordId: DEAL.id,
        }),
      );
    });

    it('should not touch the conversation of an analysis already linked to the deal', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [buildAnalysis({ status: 'APROVADO' })],
      });

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id);

      expect(repositories.mensagemChat.update).not.toHaveBeenCalled();
    });
  });

  describe('syncDecisionToDeal', () => {
    it('should send the deal to Perdido when the analysis is rejected', async () => {
      const { service, repositories } = setup({});

      await service.syncDecisionToDeal(WORKSPACE_ID, DEAL.id, 'REPROVADO');

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        {
          decisaoJuridica: 'REPROVADO',
          status: 'PERDIDO',
          updatedBy: SYSTEM_ACTOR,
        },
      );
    });

    it('should only release the deal when approved with caveats', async () => {
      const { service, repositories } = setup({});

      await service.syncDecisionToDeal(WORKSPACE_ID, DEAL.id, 'COM_RESSALVAS');

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'COM_RESSALVAS', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should release the proposal and warn the closer when the pre-analysis is finished', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        responsavelComercialId: 'closer-id',
      });

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
      );

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'PRE_ANALISE_FINALIZADA', updatedBy: SYSTEM_ACTOR },
      );
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          targetRecordId: DEAL.id,
          mentionedMembers: [expect.objectContaining({ id: 'closer-id' })],
          text: expect.stringContaining('deságio de 40%'),
        }),
      );
    });

    it('should move a deal still in Jurídico to the Pré-análise finalizada stage and say so in the notice', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        responsavelComercialId: 'closer-id',
      });
      // A advogada finaliza; o closer é quem recebe o aviso
      repositories.workspaceMember.findOne.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve(
            where.id === 'lawyer-member-id'
              ? {
                  id: 'lawyer-member-id',
                  name: { firstName: 'Vitória', lastName: 'Advogada' },
                }
              : {
                  id: 'closer-id',
                  name: { firstName: 'Ana', lastName: 'Closer' },
                },
          ),
      );

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
        'PRE_ANALISE_AUTOMATICA',
        { actorMemberId: 'lawyer-member-id' },
      );

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        {
          status: 'PRE_ANALISE_FINALIZADA',
          updatedBy: expect.objectContaining({
            workspaceMemberId: 'lawyer-member-id',
          }),
        },
      );
      expect(chatMessageService.post).toHaveBeenCalledTimes(1);
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            'O negócio foi movido para Pré-análise finalizada e está liberado para a proposta.',
          ),
        }),
      );
    });

    it.each(['PROPOSTA_ENVIADA', 'EM_NEGOCIACAO', 'STAND_BY', 'PERDIDO'])(
      'should leave a deal in %s where it is when the pre-analysis is finished',
      async (dealStatus) => {
        const { service, repositories, chatMessageService } = setup({});
        repositories.negociacao.findOne.mockResolvedValue({
          ...DEAL,
          status: dealStatus,
        });

        await service.syncDecisionToDeal(
          WORKSPACE_ID,
          DEAL.id,
          'PRE_ANALISE_FINALIZADA',
          'analysis-id',
        );

        expect(repositories.negociacao.update).toHaveBeenCalledTimes(1);
        expect(repositories.negociacao.update).toHaveBeenCalledWith(
          { id: DEAL.id },
          {
            decisaoJuridica: 'PRE_ANALISE_FINALIZADA',
            updatedBy: SYSTEM_ACTOR,
          },
        );
        expect(chatMessageService.post).toHaveBeenCalledWith(
          expect.objectContaining({
            text: expect.stringContaining(
              '. O negócio está liberado para a proposta.',
            ),
          }),
        );
      },
    );

    it('should still save the decision and warn the closer when the workspace lacks the new stage', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.negociacao.update.mockImplementation(
        (_where: unknown, data: Record<string, unknown>) =>
          data.status === 'PRE_ANALISE_FINALIZADA'
            ? Promise.reject(new Error('invalid input value for enum'))
            : Promise.resolve(undefined),
      );

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
      );

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'PRE_ANALISE_FINALIZADA', updatedBy: SYSTEM_ACTOR },
      );
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            '. O negócio está liberado para a proposta.',
          ),
        }),
      );
    });

    it.each([
      'DUE',
      'ANALISE_DEFINITIVA',
      'APROVADO',
      'PRE_ANALISE_AUTOMATICA',
    ])(
      'should not move the deal stage when the analysis goes to %s',
      async (analysisStatus) => {
        const { service, repositories } = setup({});

        await service.syncDecisionToDeal(
          WORKSPACE_ID,
          DEAL.id,
          analysisStatus,
          'analysis-id',
        );

        expect(repositories.negociacao.update).not.toHaveBeenCalledWith(
          { id: DEAL.id },
          expect.objectContaining({ status: 'PRE_ANALISE_FINALIZADA' }),
        );
      },
    );

    it('should say the credit right became a precatório in the single pre-analysis notice', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        responsavelComercialId: 'closer-id',
      });
      repositories.direitoCreditorio.findOne.mockResolvedValue({
        id: 'credit-right-id',
        etapa: 'VIROU_PRECATORIO',
        valorAtualizado: { amountMicros: 300_000_000_000, currencyCode: 'BRL' },
      });

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
        'DIREITO_CREDITORIO',
      );

      expect(chatMessageService.post).toHaveBeenCalledTimes(1);
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            'o direito creditório virou precatório e a pré-análise foi retomada e finalizada',
          ),
        }),
      );
    });

    it('should use the credit right updated value when the analysis has none', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.analiseJuridica.findOne.mockResolvedValue(
        buildAnalysis({ status: 'PRE_ANALISE_FINALIZADA' }),
      );
      repositories.direitoCreditorio.findOne.mockResolvedValue({
        id: 'credit-right-id',
        etapa: 'VIROU_PRECATORIO',
        valorAtualizado: { amountMicros: 300_000_000_000, currencyCode: 'BRL' },
      });

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
        'DIREITO_CREDITORIO',
      );

      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringMatching(/virou precatório.*300\.000,00/),
        }),
      );
    });

    it('should post the plain notice when legal finishes a credit-right analysis by hand', async () => {
      const { service, chatMessageService } = setup({});

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'PRE_ANALISE_FINALIZADA',
        'analysis-id',
        'DIREITO_CREDITORIO',
      );

      expect(chatMessageService.post).toHaveBeenCalledTimes(1);
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringMatching(/^a pré-análise foi finalizada/),
        }),
      );
    });

    it('should not post the pre-analysis notice when the analysis goes to Due', async () => {
      const { service, chatMessageService } = setup({});

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'DUE',
        'analysis-id',
      );

      expect(chatMessageService.post).not.toHaveBeenCalled();
    });

    it.each([
      ['APROVADO', 'aprovou a análise. O negócio está liberado'],
      ['COM_RESSALVAS', 'aprovou a análise com ressalvas'],
      ['REPROVADO', 'reprovou a análise'],
    ])(
      'should warn the closer in the deal chat when the analysis is %s',
      async (status, expectedText) => {
        const { service, repositories, chatMessageService } = setup({});
        repositories.negociacao.findOne.mockResolvedValue({
          ...DEAL,
          responsavelComercialId: 'closer-id',
        });

        await service.syncDecisionToDeal(
          WORKSPACE_ID,
          DEAL.id,
          status,
          'analysis-id',
        );

        expect(chatMessageService.post).toHaveBeenCalledTimes(1);
        expect(chatMessageService.post).toHaveBeenCalledWith(
          expect.objectContaining({
            targetObjectNameSingular: 'negociacao',
            targetRecordId: DEAL.id,
            mentionedMembers: [expect.objectContaining({ id: 'closer-id' })],
            text: expect.stringContaining(expectedText),
          }),
        );
      },
    );

    it('should not warn anyone while the analysis is still in progress', async () => {
      const { service, chatMessageService } = setup({});

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'ANALISE_DEFINITIVA',
        'analysis-id',
      );

      expect(chatMessageService.post).not.toHaveBeenCalled();
    });
  });

  describe('syncLawyerToDeal', () => {
    it('should copy the analysis lawyer to the deal', async () => {
      const { service, repositories } = setup({});

      await service.syncLawyerToDeal(WORKSPACE_ID, DEAL.id, 'lawyer-id');

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { advogadoJuridicoId: 'lawyer-id', updatedBy: SYSTEM_ACTOR },
      );
    });

    it('should clear the deal lawyer when the analysis loses it', async () => {
      const { service, repositories } = setup({});

      await service.syncLawyerToDeal(WORKSPACE_ID, DEAL.id, null);

      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { advogadoJuridicoId: null, updatedBy: SYSTEM_ACTOR },
      );
    });
  });

  describe('startDueWhenReady', () => {
    const finishedAnalysis = buildAnalysis({
      status: 'PRE_ANALISE_FINALIZADA',
      advogadoResponsavelId: 'lawyer-id',
    });
    const ACCEPTED_DEAL = {
      ...DEAL,
      aceite: true,
      responsavelComercialId: 'closer-id',
    };

    it('should move the analysis to Due and warn lawyer and closer once, when everything is ready', async () => {
      const { service, repositories, chatMessageService, validator } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      repositories.analiseJuridica.findOne.mockResolvedValue(finishedAnalysis);
      repositories.workspaceMember.findOne.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve({
            id: where.id,
            name: { firstName: where.id, lastName: '' },
          }),
      );

      await service.startDueWhenReady(WORKSPACE_ID, { dealIds: [DEAL.id] });

      // Conferido pela mesma regra de etapa que vale na tela
      expect(validator.validateStageChange).toHaveBeenCalledWith(
        expect.objectContaining({
          objectName: 'analiseJuridica',
          recordIds: ['analysis-id'],
          data: { status: 'DUE' },
        }),
      );
      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id', status: 'PRE_ANALISE_FINALIZADA' },
        { status: 'DUE', updatedBy: SYSTEM_ACTOR },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        { decisaoJuridica: 'AGUARDANDO_DUE', updatedBy: SYSTEM_ACTOR },
      );
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          targetObjectNameSingular: 'negociacao',
          targetRecordId: DEAL.id,
          mentionedMembers: [
            expect.objectContaining({ id: 'lawyer-id' }),
            expect.objectContaining({ id: 'closer-id' }),
          ],
          text: expect.stringContaining('movida para a Due'),
        }),
      );
      expect(chatMessageService.post).toHaveBeenCalledTimes(1);
    });

    it('should not move without the acceptance marked on the deal', async () => {
      const { service, repositories, chatMessageService, validator } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        aceite: false,
      });

      await service.startDueWhenReady(
        WORKSPACE_ID,
        { analysisIds: ['analysis-id'] },
        { notifyMissing: true },
      );

      expect(validator.validateStageChange).not.toHaveBeenCalled();
      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
      expect(chatMessageService.post).not.toHaveBeenCalled();
    });

    it('should not move while the Due rule is missing something, and say what is missing on the acceptance', async () => {
      const { service, repositories, chatMessageService, validator } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      validator.validateStageChange.mockRejectedValue(
        new CommonQueryRunnerException(
          'Missing required fields for stage DUE: documento Comprovante de residência',
          CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
          { userFriendlyMessage: { id: 'missing', message: 'falta' } },
        ),
      );

      await service.startDueWhenReady(
        WORKSPACE_ID,
        { dealIds: [DEAL.id] },
        { notifyMissing: true },
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            'falta: documento Comprovante de residência',
          ),
        }),
      );
    });

    it('should stay silent when a document arrives and something is still missing', async () => {
      const { service, repositories, chatMessageService, validator } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      validator.validateStageChange.mockRejectedValue(
        new CommonQueryRunnerException(
          'Missing required fields for stage DUE: documento Traslado',
          CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
          { userFriendlyMessage: { id: 'missing', message: 'falta' } },
        ),
      );

      await service.startDueWhenReady(WORKSPACE_ID, {
        precatorioIds: ['precatorio-id'],
      });

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
      expect(chatMessageService.post).not.toHaveBeenCalled();
    });

    it('should still move to Due and say so when there is no responsible lawyer', async () => {
      const { service, repositories, chatMessageService } = setup({
        analysesByDeal: [
          buildAnalysis({
            status: 'PRE_ANALISE_FINALIZADA',
            advogadoResponsavelId: null,
          }),
        ],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      repositories.analiseJuridica.findOne.mockResolvedValue(
        buildAnalysis({
          status: 'PRE_ANALISE_FINALIZADA',
          advogadoResponsavelId: null,
        }),
      );

      await service.startDueWhenReady(WORKSPACE_ID, { dealIds: [DEAL.id] });

      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id', status: 'PRE_ANALISE_FINALIZADA' },
        { status: 'DUE', updatedBy: SYSTEM_ACTOR },
      );
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining('Ainda não há advogado responsável'),
        }),
      );
    });

    it.each(['DUE', 'APROVADO', 'REPROVADO'])(
      'should do nothing when the analysis is in %s',
      async (status) => {
        const { service, repositories, chatMessageService } = setup({
          analysesByDeal: [buildAnalysis({ status })],
        });
        repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);

        await service.startDueWhenReady(
          WORKSPACE_ID,
          { dealIds: [DEAL.id] },
          { notifyMissing: true },
        );

        expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
        expect(chatMessageService.post).not.toHaveBeenCalled();
      },
    );

    it('should ignore an older analysis of the same deal', async () => {
      const { service, repositories, validator } = setup({
        analysesByDeal: [
          buildAnalysis({
            id: 'newer-analysis-id',
            status: 'PRE_ANALISE_AUTOMATICA',
            createdAt: '2026-12-01T12:00:00.000Z',
          }),
          finishedAnalysis,
        ],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);

      await service.startDueWhenReady(WORKSPACE_ID, {
        analysisIds: ['analysis-id'],
      });

      expect(validator.validateStageChange).not.toHaveBeenCalled();
      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });

    it('should tell the closer the Due will start later when the acceptance comes before the pre-analysis is finished', async () => {
      const { service, repositories, chatMessageService } = setup({
        analysesByDeal: [buildAnalysis({ status: 'PRE_ANALISE_AUTOMATICA' })],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);

      await service.startDueWhenReady(
        WORKSPACE_ID,
        { dealIds: [DEAL.id] },
        { notifyMissing: true },
      );

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
      expect(chatMessageService.post).toHaveBeenCalledTimes(1);
      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            'quando o jurídico finalizar a pré-análise',
          ),
        }),
      );
    });

    it('should not move nor warn twice when another trigger moved it first', async () => {
      const { service, repositories, chatMessageService } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      repositories.analiseJuridica.findOne.mockResolvedValue(finishedAnalysis);
      repositories.analiseJuridica.update.mockResolvedValue({ affected: 0 });

      await service.startDueWhenReady(WORKSPACE_ID, { dealIds: [DEAL.id] });

      expect(repositories.negociacao.update).not.toHaveBeenCalled();
      expect(chatMessageService.post).not.toHaveBeenCalled();
    });

    it('should find the analysis through the deal when the document is in the deal precatório folder', async () => {
      const { service, repositories, validator } = setup({
        analysesByDeal: [
          buildAnalysis({
            status: 'PRE_ANALISE_FINALIZADA',
            precatorioId: null,
          }),
        ],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);
      repositories.negociacao.find.mockResolvedValue([{ id: DEAL.id }]);

      await service.startDueWhenReady(WORKSPACE_ID, {
        precatorioIds: ['deal-precatorio-id'],
      });

      expect(validator.validateStageChange).toHaveBeenCalledWith(
        expect.objectContaining({ recordIds: ['analysis-id'] }),
      );
    });

    it('should look for the newest analysis of the deal', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [finishedAnalysis],
      });
      repositories.negociacao.findOne.mockResolvedValue(ACCEPTED_DEAL);

      await service.startDueWhenReady(WORKSPACE_ID, { dealIds: [DEAL.id] });

      expect(repositories.analiseJuridica.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { negociacaoId: DEAL.id },
          order: { createdAt: 'DESC' },
          take: 1,
        }),
      );
    });
  });

  describe('author of the automation', () => {
    const VITORIA = {
      id: 'vitoria-id',
      name: { firstName: 'Vitória', lastName: 'Rossato' },
    };
    const VITORIA_ACTOR = {
      source: 'MANUAL',
      workspaceMemberId: 'vitoria-id',
      name: 'Vitória Rossato',
      context: {},
    };

    it('should write the deal in the name of who rejected the analysis, with the loss reason', async () => {
      const { service, repositories, globalWorkspaceOrmManager } = setup({});
      repositories.workspaceMember.findOne.mockResolvedValue(VITORIA);

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'REPROVADO',
        'analysis-id',
        'PRE_ANALISE_AUTOMATICA',
        {
          actorMemberId: 'vitoria-id',
          rejectionReason: 'BLOQUEIO_PENHORA',
          rejectionDetail: 'bloqueio do precatório',
        },
      );

      // o contexto carrega a pessoa: o histórico do negócio mostra a Vitória
      expect(
        globalWorkspaceOrmManager.executeInWorkspaceContext,
      ).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          type: 'system',
          workspaceMemberId: 'vitoria-id',
        }),
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        {
          decisaoJuridica: 'REPROVADO',
          status: 'PERDIDO',
          updatedBy: VITORIA_ACTOR,
        },
      );
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        {
          motivoPerda: 'ANALISE_RECUSADA',
          detalhePerda:
            'Reprovado no jurídico por Vitória Rossato: Bloqueio / penhora do crédito — bloqueio do precatório',
        },
      );
    });

    it('should tell the closer the rejection reason', async () => {
      const { service, repositories, chatMessageService } = setup({});
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        responsavelComercialId: 'closer-id',
      });

      await service.syncDecisionToDeal(
        WORKSPACE_ID,
        DEAL.id,
        'REPROVADO',
        'analysis-id',
        null,
        { rejectionReason: 'JA_PAGO' },
      );

      expect(chatMessageService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'o jurídico reprovou a análise (motivo: Crédito já pago). O negócio foi movido para Perdido.',
        }),
      );
    });

    it('should still send the deal to Perdido when the workspace lacks the loss fields', async () => {
      const { service, repositories } = setup({});
      repositories.negociacao.update.mockImplementation(
        (_where: unknown, data: Record<string, unknown>) =>
          'motivoPerda' in data
            ? Promise.reject(
                new Error('Field metadata for field "motivoPerda" is missing'),
              )
            : Promise.resolve(undefined),
      );

      await expect(
        service.syncDecisionToDeal(WORKSPACE_ID, DEAL.id, 'REPROVADO'),
      ).resolves.toBeUndefined();
      expect(repositories.negociacao.update).toHaveBeenCalledWith(
        { id: DEAL.id },
        {
          decisaoJuridica: 'REPROVADO',
          status: 'PERDIDO',
          updatedBy: SYSTEM_ACTOR,
        },
      );
    });

    it('should not fill a loss reason when the analysis is not rejected', async () => {
      const { service, repositories } = setup({});

      await service.syncDecisionToDeal(WORKSPACE_ID, DEAL.id, 'APROVADO');

      expect(repositories.negociacao.update).toHaveBeenCalledTimes(1);
    });

    it('should open the analysis in the name of who moved the deal to Jurídico', async () => {
      const { service, repositories } = setup({});
      repositories.workspaceMember.findOne.mockResolvedValue(VITORIA);

      await service.mirrorDealToJuridico(WORKSPACE_ID, DEAL.id, 'vitoria-id');

      expect(repositories.analiseJuridica.save).toHaveBeenCalledWith(
        expect.objectContaining({
          createdBy: VITORIA_ACTOR,
          updatedBy: VITORIA_ACTOR,
        }),
      );
    });

    it('should move to Due in the name of who marked the acceptance', async () => {
      const { service, repositories } = setup({
        analysesByDeal: [buildAnalysis({ status: 'PRE_ANALISE_FINALIZADA' })],
      });
      repositories.negociacao.findOne.mockResolvedValue({
        ...DEAL,
        aceite: true,
      });
      repositories.workspaceMember.findOne.mockResolvedValue(VITORIA);

      await service.startDueWhenReady(
        WORKSPACE_ID,
        { dealIds: [DEAL.id] },
        { actorMemberId: 'vitoria-id' },
      );

      expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
        { id: 'analysis-id', status: 'PRE_ANALISE_FINALIZADA' },
        { status: 'DUE', updatedBy: VITORIA_ACTOR },
      );
    });
  });
});
