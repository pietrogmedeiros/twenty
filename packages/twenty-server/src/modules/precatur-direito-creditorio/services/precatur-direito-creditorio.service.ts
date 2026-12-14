import { Injectable } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { Not } from 'typeorm';

import { CommonQueryRunnerException } from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { type PrecaturChatMentionedMember } from 'src/modules/precatur-chat/utils/build-precatur-chat-system-message.util';
import { PRECATUR_DIREITO_CREDITORIO } from 'src/modules/precatur-direito-creditorio/constants/precatur-direito-creditorio.constants';
import {
  formatPrecaturCurrency,
  hasPrecaturCurrencyAmount,
  type PrecaturCurrencyValue,
} from 'src/modules/precatur-direito-creditorio/utils/format-precatur-currency.util';
import {
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import { buildPrecaturJuridicoSystemActor } from 'src/modules/precatur-juridico/utils/build-precatur-juridico-system-actor.util';
import { getPrecaturActiveFieldNames } from 'src/modules/precatur-deal-summary/utils/get-precatur-active-field-names.util';
import { getPrecaturDealRequisitionTypeUpdate } from 'src/modules/precatur-direito-creditorio/utils/get-precatur-deal-requisition-type-update.util';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

type AnalysisRecord = {
  id: string;
  name: string | null;
  status: string | null;
  negociacaoId: string | null;
  precatorioId: string | null;
  advogadoResponsavelId: string | null;
};

type DireitoCreditorioRecord = {
  id: string;
  name: string | null;
  etapa: string | null;
  analiseJuridicaId: string | null;
  negociacaoId: string | null;
  precatorioId: string | null;
  valorAtualizado: PrecaturCurrencyValue;
};

type DealRecord = {
  id: string;
  name: string | null;
  responsavelComercialId: string | null;
  tipoRequisicao?: string | null;
  updatedBy?: unknown;
};

@Injectable()
export class PrecaturDireitoCreditorioService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturChatSystemMessageService: PrecaturChatSystemMessageService,
    private readonly precaturStageRuleValidatorService: PrecaturStageRuleValidatorService,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  // "Precatório / RPV" do negócio acompanha o workflow (ver constantes).
  // source: a análise que entrou em "Direito creditório" ou o card de direito
  // creditório que virou precatório.
  async syncDealRequisitionType(
    workspaceId: string,
    source:
      | { kind: 'analysisEnteredCreditRight'; analysisId: string }
      | { kind: 'direitoBecamePrecatorio'; direitoId: string },
  ) {
    const fieldName = PRECATUR_DIREITO_CREDITORIO.dealRequisitionTypeFieldName;
    const activeFieldNames = await getPrecaturActiveFieldNames(
      this.flatEntityMapsCacheService,
      workspaceId,
      [PRECATUR_JURIDICO_DEAL_OBJECT_NAME],
    );

    if (!activeFieldNames[PRECATUR_JURIDICO_DEAL_OBJECT_NAME].has(fieldName)) {
      return;
    }

    await this.inWorkspace(workspaceId, async () => {
      let dealId: string | null = null;

      if (source.kind === 'analysisEnteredCreditRight') {
        const analysis = await (
          await this.getRepository<AnalysisRecord>(
            workspaceId,
            PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
          )
        ).findOne({ where: { id: source.analysisId } });

        dealId = analysis?.negociacaoId ?? null;
      } else {
        const direito = await (
          await this.getRepository<DireitoCreditorioRecord>(
            workspaceId,
            PRECATUR_DIREITO_CREDITORIO.objectName,
          )
        ).findOne({ where: { id: source.direitoId } });

        dealId = direito?.negociacaoId ?? null;

        if (!isDefined(dealId) && isDefined(direito?.analiseJuridicaId)) {
          const analysis = await (
            await this.getRepository<AnalysisRecord>(
              workspaceId,
              PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
            )
          ).findOne({ where: { id: direito.analiseJuridicaId } });

          dealId = analysis?.negociacaoId ?? null;
        }
      }

      if (!isDefined(dealId)) {
        return;
      }

      const dealRepository = await this.getRepository<DealRecord>(
        workspaceId,
        PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      );
      const deal = await dealRepository.findOne({ where: { id: dealId } });

      if (!isDefined(deal)) {
        return;
      }

      const newValue = getPrecaturDealRequisitionTypeUpdate(
        source.kind,
        deal.tipoRequisicao ?? null,
      );

      if (newValue === null) {
        return;
      }

      await dealRepository.update(
        { id: deal.id },
        {
          [fieldName]: newValue,
          updatedBy: buildPrecaturJuridicoSystemActor().updatedBy,
        },
      );
    });
  }

  // Análise foi para "Direito creditório": abre o card (um aberto por análise)
  async openFromAnalysis(workspaceId: string, analysisId: string) {
    await this.inWorkspace(workspaceId, async () => {
      const analysisRepository = await this.getRepository<AnalysisRecord>(
        workspaceId,
        PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      );
      const direitoRepository =
        await this.getRepository<DireitoCreditorioRecord>(
          workspaceId,
          PRECATUR_DIREITO_CREDITORIO.objectName,
        );

      const analysis = await analysisRepository.findOne({
        where: { id: analysisId },
      });

      if (!isDefined(analysis)) {
        return;
      }

      const openCount = await direitoRepository.count({
        where: {
          analiseJuridicaId: analysisId,
          etapa: Not(PRECATUR_DIREITO_CREDITORIO.becamePrecatorioStage),
        },
      });

      if (openCount > 0) {
        return;
      }

      await direitoRepository.save({
        ...buildPrecaturJuridicoSystemActor(),
        name: analysis.name,
        etapa: PRECATUR_DIREITO_CREDITORIO.firstStage,
        analiseJuridicaId: analysis.id,
        negociacaoId: analysis.negociacaoId,
        precatorioId: analysis.precatorioId,
        responsavelJuridicoId: analysis.advogadoResponsavelId,
      });
    });
  }

  // Virou precatório: valor atualizado vai para o Precatório, a pré-análise é
  // finalizada (o espelho jurídico libera a proposta e avisa o closer) e o
  // comercial é avisado. A finalização passa pela regra de etapa da
  // "Pré-análise finalizada" (10/12/2026: ano orçamentário, Previsão Alfred,
  // ano pagador, cálculo atualizado...): se faltar algo, a análise volta para a
  // Pré-análise e o jurídico é avisado do que falta.
  async completeAsPrecatorio(workspaceId: string, direitoId: string) {
    const analysisId = await this.inWorkspace(workspaceId, async () => {
      const direitoRepository =
        await this.getRepository<DireitoCreditorioRecord>(
          workspaceId,
          PRECATUR_DIREITO_CREDITORIO.objectName,
        );
      const direito = await direitoRepository.findOne({
        where: { id: direitoId },
      });

      return direito?.analiseJuridicaId ?? null;
    });
    const missingToFinish = isDefined(analysisId)
      ? await this.getPreAnalysisDoneMissingItems(workspaceId, analysisId)
      : null;

    await this.inWorkspace(workspaceId, async () => {
      const direitoRepository =
        await this.getRepository<DireitoCreditorioRecord>(
          workspaceId,
          PRECATUR_DIREITO_CREDITORIO.objectName,
        );
      const analysisRepository = await this.getRepository<AnalysisRecord>(
        workspaceId,
        PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      );

      const direito = await direitoRepository.findOne({
        where: { id: direitoId },
      });

      if (!isDefined(direito)) {
        return;
      }

      const updatedValue = direito.valorAtualizado;

      if (
        isDefined(direito.precatorioId) &&
        hasPrecaturCurrencyAmount(updatedValue)
      ) {
        const precatorioRepository = await this.getRepository<
          Record<string, unknown>
        >(workspaceId, 'precatorio');

        await precatorioRepository.update(
          { id: direito.precatorioId },
          {
            [PRECATUR_DIREITO_CREDITORIO.precatorioUpdatedValueFieldName]: {
              amountMicros: updatedValue.amountMicros,
              currencyCode: updatedValue.currencyCode || 'BRL',
            },
          },
        );
      }

      const analysis = isDefined(direito.analiseJuridicaId)
        ? await analysisRepository.findOne({
            where: { id: direito.analiseJuridicaId },
          })
        : null;

      // Só finaliza a pré-análise se o jurídico não mexeu na análise nesse meio-tempo
      const finishesPreAnalysis =
        isDefined(analysis) &&
        analysis.status === PRECATUR_DIREITO_CREDITORIO.analysisStage;

      if (finishesPreAnalysis && missingToFinish !== null) {
        // Falta algo da regra: a pré-análise é retomada pelo jurídico
        await analysisRepository.update(
          { id: analysis.id },
          { status: PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING },
        );
        await this.notifyPreAnalysisResumed(
          workspaceId,
          analysis,
          direito,
          missingToFinish,
        );

        return;
      }

      if (finishesPreAnalysis) {
        await analysisRepository.update(
          { id: analysis.id },
          { status: PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE },
        );
      }

      const dealId = direito.negociacaoId ?? analysis?.negociacaoId ?? null;

      // Um aviso só: análise ligada ao negócio e finalizada aqui → o aviso de
      // "pré-análise finalizada" do jurídico já conta que virou precatório
      if (
        !isDefined(dealId) ||
        (finishesPreAnalysis && isDefined(analysis?.negociacaoId))
      ) {
        return;
      }

      const dealRepository = await this.getRepository<DealRecord>(
        workspaceId,
        PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      );
      const deal = await dealRepository.findOne({ where: { id: dealId } });

      if (!isDefined(deal)) {
        return;
      }

      const formattedValue = formatPrecaturCurrency(updatedValue);

      await this.precaturChatSystemMessageService.post({
        workspaceId,
        targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
        targetRecordId: deal.id,
        targetRecordLabel: deal.name ?? 'Negociação',
        mentionedMembers: await this.findMembers(workspaceId, [
          deal.responsavelComercialId,
        ]),
        text: `o direito creditório "${direito.name ?? deal.name ?? ''}" virou precatório${isDefined(formattedValue) ? ` com valor atualizado de ${formattedValue}` : ''}.${finishesPreAnalysis ? ' A pré-análise foi retomada e finalizada.' : ''}`,
      });
    });
  }

  // null = a análise pode ir para a "Pré-análise finalizada"; senão, o que
  // falta (texto da regra de etapa)
  private async getPreAnalysisDoneMissingItems(
    workspaceId: string,
    analysisId: string,
  ): Promise<string | null> {
    try {
      await this.precaturStageRuleValidatorService.validateStageChange({
        authContext: buildSystemAuthContext(workspaceId),
        objectName: PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
        recordIds: [analysisId],
        data: { status: PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE },
      });

      return null;
    } catch (error) {
      if (error instanceof CommonQueryRunnerException) {
        const separator = error.message.indexOf(': ');

        return separator >= 0 ? error.message.slice(separator + 2) : '';
      }

      throw error;
    }
  }

  // Aviso no bate-papo do negócio (ou da análise, sem negócio), mencionando o
  // advogado responsável e o closer
  private async notifyPreAnalysisResumed(
    workspaceId: string,
    analysis: AnalysisRecord,
    direito: DireitoCreditorioRecord,
    missing: string,
  ) {
    const dealId = direito.negociacaoId ?? analysis.negociacaoId;
    const deal = isDefined(dealId)
      ? await (
          await this.getRepository<DealRecord>(
            workspaceId,
            PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
          )
        ).findOne({ where: { id: dealId } })
      : null;
    const formattedValue = formatPrecaturCurrency(direito.valorAtualizado);

    await this.precaturChatSystemMessageService.post({
      workspaceId,
      targetObjectNameSingular: isDefined(deal)
        ? PRECATUR_JURIDICO_DEAL_OBJECT_NAME
        : PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      targetRecordId: deal?.id ?? analysis.id,
      targetRecordLabel: deal?.name ?? analysis.name ?? 'Análise',
      mentionedMembers: await this.findMembers(workspaceId, [
        analysis.advogadoResponsavelId,
        deal?.responsavelComercialId ?? null,
      ]),
      text: `o direito creditório "${direito.name ?? deal?.name ?? ''}" virou precatório${isDefined(formattedValue) ? ` com valor atualizado de ${formattedValue}` : ''}. A pré-análise voltou para o jurídico completar antes de finalizar${missing.length > 0 ? `; falta: ${missing}` : ''}.`,
    });
  }

  private async findMembers(
    workspaceId: string,
    memberIds: (string | null)[],
  ): Promise<PrecaturChatMentionedMember[]> {
    const ids = memberIds.filter(isDefined);

    if (ids.length === 0) {
      return [];
    }

    const memberRepository =
      await this.getRepository<PrecaturChatMentionedMember>(
        workspaceId,
        'workspaceMember',
      );

    return Promise.all(
      ids.map((id) => memberRepository.findOne({ where: { id } })),
    ).then((members) => members.filter(isDefined));
  }

  private getRepository<T extends { id: string } | Record<string, unknown>>(
    workspaceId: string,
    objectName: string,
  ) {
    return this.globalWorkspaceOrmManager.getRepository<T>(
      workspaceId,
      objectName,
      { shouldBypassPermissionChecks: true },
    );
  }

  private inWorkspace<T>(workspaceId: string, callback: () => Promise<T>) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      callback,
      buildSystemAuthContext(workspaceId),
    );
  }
}
