import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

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
  // dados bancários, precatório, nome) vem do fillFromDeal.
  async openForClosedDeal(workspaceId: string, dealId: string) {
    const paymentId =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const paymentRepository =
            await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoPayment>(
              workspaceId,
              PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );

          const existing = await paymentRepository.findOne({
            where: {
              negociacaoId: dealId,
              tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
            },
          });

          if (isDefined(existing)) {
            return null;
          }

          const created = await paymentRepository.save({
            negociacaoId: dealId,
            tipo: PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE,
            status: PRECATUR_JURIDICO_PAYMENT_DEFAULT_STATUS,
          });

          return created.id;
        },
        buildSystemAuthContext(workspaceId),
      );

    if (isDefined(paymentId)) {
      await this.fillFromDeal(workspaceId, paymentId);
    }

    return paymentId;
  }
}
