import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
  PRECATUR_JURIDICO_PAYMENT_DEFAULT_STATUS,
  PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
  PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import {
  type PrecaturJuridicoCurrency,
  type PrecaturJuridicoDeal,
  type PrecaturJuridicoPayment,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { buildPrecaturJuridicoSystemActor } from 'src/modules/precatur-juridico/utils/build-precatur-juridico-system-actor.util';

const hasAmount = (currency: PrecaturJuridicoCurrency | null | undefined) =>
  isDefined(currency?.amountMicros) && Number(currency.amountMicros) > 0;

@Injectable()
export class PrecaturJuridicoPaymentService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  // Pagamento criado (ou ligado) pela negociação: completa o que estiver
  // vazio com os dados do negócio. Nunca sobrescreve o que o usuário digitou.
  // Devolve true quando gravou alguma coisa.
  async fillFromDeal(workspaceId: string, paymentId: string) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const paymentRepository =
          await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoPayment>(
            workspaceId,
            PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );
        const dealRepository =
          await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoDeal>(
            workspaceId,
            PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );

        const payment = await paymentRepository.findOne({
          where: { id: paymentId },
        });

        if (!isDefined(payment) || !isDefined(payment.negociacaoId)) {
          return false;
        }

        const deal = await dealRepository.findOne({
          where: { id: payment.negociacaoId },
        });

        if (!isDefined(deal)) {
          return false;
        }

        // O que o cedente recebe é o "Valor Cedente" (10/12/2026); os outros
        // valores só entram se ele estiver vazio
        const dealAmount =
          [deal.valorCedente, deal.valorAquisicaoReal, deal.valorOfertado].find(
            hasAmount,
          ) ?? null;

        const update: Partial<PrecaturJuridicoPayment> = {
          ...(!isDefined(payment.precatorioId) && isDefined(deal.precatorioId)
            ? { precatorioId: deal.precatorioId }
            : {}),
          ...(!isNonEmptyString(payment.tipo)
            ? { tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE }
            : {}),
          ...(!isNonEmptyString(payment.status)
            ? { status: PRECATUR_JURIDICO_PAYMENT_DEFAULT_STATUS }
            : {}),
          ...(!hasAmount(payment.valor) && isDefined(dealAmount)
            ? {
                valor: {
                  amountMicros: dealAmount.amountMicros,
                  currencyCode: dealAmount.currencyCode ?? 'BRL',
                },
              }
            : {}),
          ...(!isNonEmptyString(payment.dadosBancariosCedente) &&
          isNonEmptyString(deal.dadosBancarios)
            ? { dadosBancariosCedente: deal.dadosBancarios }
            : {}),
          ...(!isNonEmptyString(payment.name)
            ? { name: `Pagamento ao cedente — ${deal.name ?? 'Negociação'}` }
            : {}),
        };

        if (Object.keys(update).length === 0) {
          return false;
        }

        await paymentRepository.update({ id: paymentId }, update);

        return true;
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  // Negócio entrou em "Fechado": abre o pagamento ao cedente (Previsto), um
  // por negócio. Reabrir e fechar de novo não duplica; pagamento ao cedente já
  // criado à mão para o negócio também conta. O resto (valor = Valor Cedente,
  // dados bancários, precatório, nome) vem do fillFromDeal, chamado pelo
  // evento de criação do pagamento (PrecaturJuridicoListener).
  async openForClosedDeal(workspaceId: string, dealId: string) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const paymentRepository = await this.getPaymentRepository(workspaceId);

        const existing = await paymentRepository.findOne({
          where: {
            negociacaoId: dealId,
            tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
          },
        });

        if (isDefined(existing)) {
          return null;
        }

        // Objeto custom: sem o autor o banco recusa o insert (não há default
        // para createdByName/updatedByName)
        const created = await paymentRepository.save({
          ...buildPrecaturJuridicoSystemActor(),
          negociacaoId: dealId,
          tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
          status: PRECATUR_JURIDICO_PAYMENT_DEFAULT_STATUS,
        });

        return created.id;
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  // Dados bancários do negócio mudaram: completa os pagamentos ao cedente dele
  // que ainda estão vazios (fillFromDeal nunca sobrescreve)
  async fillDealPayments(workspaceId: string, dealId: string) {
    const payments = await this.findAssignorPayments(workspaceId, [dealId]);

    for (const payment of payments) {
      await this.fillFromDeal(workspaceId, payment.id);
    }
  }

  // Negócios (dos informados) que já têm pagamento ao cedente: a partir daí os
  // dados bancários do negócio ficam travados (trava dos dados bancários)
  async findDealsWithAssignorPayment(workspaceId: string, dealIds: string[]) {
    const payments = await this.findAssignorPayments(workspaceId, dealIds);

    return new Set(
      payments
        .map((payment) => payment.negociacaoId)
        .filter((dealId): dealId is string => isDefined(dealId)),
    );
  }

  private async findAssignorPayments(workspaceId: string, dealIds: string[]) {
    if (dealIds.length === 0) {
      return [];
    }

    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () =>
        (await this.getPaymentRepository(workspaceId)).find({
          where: {
            negociacaoId: In(dealIds),
            tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
          },
        }),
      buildSystemAuthContext(workspaceId),
    );
  }

  private getPaymentRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoPayment>(
      workspaceId,
      PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }
}
