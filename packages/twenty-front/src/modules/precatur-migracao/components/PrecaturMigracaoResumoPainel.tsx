import { type PrecaturMigracaoResumo } from '@/precatur-migracao/types/PrecaturMigracaoResumo';
import { formatPrecaturMigracaoBytes } from '@/precatur-migracao/utils/formatPrecaturMigracaoBytes';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const SITUACAO_LABEL: Record<PrecaturMigracaoResumo['situacao'], string> = {
  SEM_LOTES: 'Não planejada',
  NAO_INICIADA: 'Aguardando início',
  EM_ANDAMENTO: 'Em andamento',
  PAUSADA: 'Pausada',
  CONCLUIDA: 'Concluída',
};

const SITUACAO_COR: Record<PrecaturMigracaoResumo['situacao'], string> = {
  SEM_LOTES: themeCssVariables.font.color.tertiary,
  NAO_INICIADA: themeCssVariables.font.color.tertiary,
  EM_ANDAMENTO: themeCssVariables.color.blue,
  PAUSADA: themeCssVariables.color.orange,
  CONCLUIDA: themeCssVariables.color.green,
};

const StyledPainel = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[4]};
`;

const StyledTopo = styled.div`
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
`;

const StyledSituacao = styled.span<{ cor: string }>`
  color: ${({ cor }) => cor};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledDatas = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledBarra = styled.div`
  background: ${themeCssVariables.background.transparent.light};
  border-radius: ${themeCssVariables.border.radius.pill};
  height: 10px;
  overflow: hidden;
  width: 100%;
`;

const StyledPreenchimento = styled.div<{ percentual: number }>`
  background: ${themeCssVariables.color.blue};
  height: 100%;
  transition: width 0.4s ease;
  width: ${({ percentual }) => `${percentual}%`};
`;

const StyledCartoes = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
`;

const StyledCartao = styled.div`
  border: 1px solid ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledRotulo = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledValor = styled.span`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.xl};
  font-variant-numeric: tabular-nums;
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledDetalhe = styled.span<{ isAlerta?: boolean }>`
  color: ${({ isAlerta }) =>
    isAlerta
      ? themeCssVariables.color.red
      : themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const numero = (valor: number) => valor.toLocaleString('pt-BR');

const dataHora = (data: Date | null) =>
  isDefined(data)
    ? data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : '—';

type PrecaturMigracaoResumoPainelProps = {
  resumo: PrecaturMigracaoResumo;
};

export const PrecaturMigracaoResumoPainel = ({
  resumo,
}: PrecaturMigracaoResumoPainelProps) => {
  const processados = resumo.negociosOk + resumo.negociosErro;
  const percentual =
    resumo.negociosTotal > 0
      ? Math.min((processados / resumo.negociosTotal) * 100, 100)
      : 0;

  return (
    <StyledPainel>
      <StyledTopo>
        <StyledSituacao cor={SITUACAO_COR[resumo.situacao]}>
          {SITUACAO_LABEL[resumo.situacao]} ·{' '}
          {percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
        </StyledSituacao>
        <StyledDatas>
          Início {dataHora(resumo.iniciadoEm)} · Última atualização{' '}
          {dataHora(resumo.ultimaAtualizacao)}
          {isDefined(resumo.previsaoTermino) &&
            ` · Previsão de término ${dataHora(resumo.previsaoTermino)}`}
        </StyledDatas>
      </StyledTopo>
      <StyledBarra>
        <StyledPreenchimento percentual={percentual} />
      </StyledBarra>
      <StyledCartoes>
        <StyledCartao>
          <StyledRotulo>Negócios</StyledRotulo>
          <StyledValor>
            {numero(resumo.negociosOk)} / {numero(resumo.negociosTotal)}
          </StyledValor>
          <StyledDetalhe isAlerta={resumo.negociosErro > 0}>
            {numero(resumo.negociosErro)} com erro
          </StyledDetalhe>
        </StyledCartao>
        <StyledCartao>
          <StyledRotulo>Lotes</StyledRotulo>
          <StyledValor>
            {numero(resumo.lotesProcessados)} / {numero(resumo.lotesTotal)}
          </StyledValor>
          <StyledDetalhe isAlerta={resumo.lotesComErro > 0}>
            {isDefined(resumo.loteAtual)
              ? `Rodando: ${resumo.loteAtual.name ?? `lote ${resumo.loteAtual.numero}`}`
              : `${numero(resumo.lotesComErro)} com erro`}
          </StyledDetalhe>
        </StyledCartao>
        <StyledCartao>
          <StyledRotulo>Comentários</StyledRotulo>
          <StyledValor>{numero(resumo.comentarios)}</StyledValor>
          <StyledDetalhe>migrados para o histórico</StyledDetalhe>
        </StyledCartao>
        <StyledCartao>
          <StyledRotulo>Arquivos</StyledRotulo>
          <StyledValor>{numero(resumo.arquivos)}</StyledValor>
          <StyledDetalhe isAlerta={resumo.arquivosErro > 0}>
            {numero(resumo.arquivosErro)} com erro
          </StyledDetalhe>
        </StyledCartao>
        <StyledCartao>
          <StyledRotulo>Volume transferido</StyledRotulo>
          <StyledValor>{formatPrecaturMigracaoBytes(resumo.bytes)}</StyledValor>
          <StyledDetalhe>enviado ao armazenamento (R2)</StyledDetalhe>
        </StyledCartao>
      </StyledCartoes>
    </StyledPainel>
  );
};
