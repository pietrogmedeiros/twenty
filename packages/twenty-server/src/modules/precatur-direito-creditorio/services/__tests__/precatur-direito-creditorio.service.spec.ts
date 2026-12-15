import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturDireitoCreditorioService } from 'src/modules/precatur-direito-creditorio/services/precatur-direito-creditorio.service';
import { type PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

const WORKSPACE_ID = 'workspace-id';

const setup = () => {
  const repositories: Record<string, Record<string, jest.Mock>> = {
    direitoCreditorio: {
      findOne: jest.fn().mockResolvedValue({
        id: 'direito-id',
        name: 'Direito',
        etapa: 'VIROU_PRECATORIO',
        analiseJuridicaId: 'analysis-id',
        negociacaoId: 'deal-id',
        precatorioId: null,
        valorAtualizado: null,
      }),
    },
    analiseJuridica: {
      findOne: jest.fn().mockResolvedValue({
        id: 'analysis-id',
        name: 'Análise',
        status: 'DIREITO_CREDITORIO',
        negociacaoId: 'deal-id',
        precatorioId: null,
        advogadoResponsavelId: 'lawyer-id',
      }),
      update: jest.fn().mockResolvedValue(undefined),
    },
    negociacao: {
      findOne: jest.fn().mockResolvedValue({
        id: 'deal-id',
        name: 'Negócio',
        responsavelComercialId: 'closer-id',
      }),
    },
    workspaceMember: {
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({ id: where.id, name: { firstName: where.id } }),
      ),
    },
  };
  const chat = { post: jest.fn().mockResolvedValue(undefined) };
  const validator = {
    validateStageChange: jest.fn().mockResolvedValue(undefined),
  };
  const service = new PrecaturDireitoCreditorioService(
    {
      executeInWorkspaceContext: jest.fn((callback: () => unknown) =>
        callback(),
      ),
      getRepository: jest.fn((_workspaceId: string, objectName: string) =>
        Promise.resolve(repositories[objectName]),
      ),
    } as unknown as GlobalWorkspaceOrmManager,
    chat as unknown as PrecaturChatSystemMessageService,
    validator as unknown as PrecaturStageRuleValidatorService,
    {} as WorkspaceManyOrAllFlatEntityMapsCacheService,
  );

  return { service, repositories, chat, validator };
};

describe('PrecaturDireitoCreditorioService.completeAsPrecatorio', () => {
  it('should finish the pre-analysis when its stage rule is met', async () => {
    const { service, repositories, validator } = setup();

    await service.completeAsPrecatorio(WORKSPACE_ID, 'direito-id');

    expect(validator.validateStageChange).toHaveBeenCalledWith(
      expect.objectContaining({
        objectName: 'analiseJuridica',
        recordIds: ['analysis-id'],
        data: { status: 'PRE_ANALISE_FINALIZADA' },
      }),
    );
    expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
      { id: 'analysis-id' },
      { status: 'PRE_ANALISE_FINALIZADA' },
    );
  });

  it('should send the pre-analysis back to the lawyer, saying what is missing, instead of finishing it incomplete', async () => {
    const { service, repositories, validator, chat } = setup();
    validator.validateStageChange.mockRejectedValue(
      new CommonQueryRunnerException(
        'Missing required fields for stage PRE_ANALISE_FINALIZADA: Previsão Alfred, documento Cálculo atualizado',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        { userFriendlyMessage: { id: 'missing', message: 'falta' } },
      ),
    );

    await service.completeAsPrecatorio(WORKSPACE_ID, 'direito-id');

    expect(repositories.analiseJuridica.update).toHaveBeenCalledWith(
      { id: 'analysis-id' },
      { status: 'PRE_ANALISE_AUTOMATICA' },
    );
    expect(repositories.analiseJuridica.update).not.toHaveBeenCalledWith(
      { id: 'analysis-id' },
      { status: 'PRE_ANALISE_FINALIZADA' },
    );
    expect(chat.post).toHaveBeenCalledWith(
      expect.objectContaining({
        targetRecordId: 'deal-id',
        mentionedMembers: [
          expect.objectContaining({ id: 'lawyer-id' }),
          expect.objectContaining({ id: 'closer-id' }),
        ],
        text: expect.stringContaining(
          'falta: Previsão Alfred, documento Cálculo atualizado',
        ),
      }),
    );
  });
});
