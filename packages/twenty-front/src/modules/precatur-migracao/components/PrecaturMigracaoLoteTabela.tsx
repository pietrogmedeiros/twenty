import {
  type PrecaturMigracaoLote,
  type PrecaturMigracaoLoteStatus,
} from '@/precatur-migracao/types/PrecaturMigracaoLote';
import { formatPrecaturMigracaoBytes } from '@/precatur-migracao/utils/formatPrecaturMigracaoBytes';
import { styled } from '@linaria/react';
import { useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const STATUS_LABEL: Record<PrecaturMigracaoLoteStatus, string> = {
  PENDENTE: 'Pendente',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDO: 'Concluído',
  COM_ERROS: 'Com erros',
  FALHOU: 'Falhou',
};

const STATUS_COR: Record<PrecaturMigracaoLoteStatus, string> = {
  PENDENTE: themeCssVariables.font.color.tertiary,
  EM_ANDAMENTO: themeCssVariables.color.blue,
  CONCLUIDO: themeCssVariables.color.green,
  COM_ERROS: themeCssVariables.color.orange,
  FALHOU: themeCssVariables.color.red,
};

type Filtro = 'TODOS' | 'COM_PROBLEMA';

const StyledFiltros = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledFiltro = styled.button<{ isActive: boolean }>`
  background: ${({ isActive }) =>
    isActive ? themeCssVariables.background.transparent.medium : 'none'};
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${({ isActive }) =>
    isActive
      ? themeCssVariables.font.color.primary
      : themeCssVariables.font.color.tertiary};
  cursor: pointer;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
`;

const StyledTabela = styled.table`
  border-collapse: collapse;
  font-size: ${themeCssVariables.font.size.md};
  width: 100%;

  th {
    border-bottom: 1px solid ${themeCssVariables.border.color.medium};
    color: ${themeCssVariables.font.color.tertiary};
    font-weight: ${themeCssVariables.font.weight.medium};
    padding: ${themeCssVariables.spacing[2]};
    text-align: left;
  }

  td {
    border-bottom: 1px solid ${themeCssVariables.border.color.light};
    color: ${themeCssVariables.font.color.primary};
    font-variant-numeric: tabular-nums;
    padding: ${themeCssVariables.spacing[2]};
    vertical-align: top;
  }
`;

const StyledStatus = styled.span<{ cor: string }>`
  color: ${({ cor }) => cor};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledErrosBotao = styled.button`
  background: none;
  border: none;
  color: ${themeCssVariables.color.red};
  cursor: pointer;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  padding: 0;
  text-decoration: underline;
`;

const StyledErros = styled.pre`
  background: ${themeCssVariables.background.transparent.lighter};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  margin: ${themeCssVariables.spacing[1]} 0 0;
  max-height: 200px;
  overflow: auto;
  padding: ${themeCssVariables.spacing[2]};
  white-space: pre-wrap;
`;

const StyledVazio = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  padding: ${themeCssVariables.spacing[4]};
  text-align: center;
`;

const numero = (valor: number | null) => (valor ?? 0).toLocaleString('pt-BR');

const duracao = (lote: PrecaturMigracaoLote) => {
  if (!isDefined(lote.iniciadoEm) || !isDefined(lote.concluidoEm)) {
    return '—';
  }

  const segundos = Math.round(
    (new Date(lote.concluidoEm).getTime() -
      new Date(lote.iniciadoEm).getTime()) /
      1000,
  );

  return segundos >= 60
    ? `${Math.floor(segundos / 60)} min ${segundos % 60} s`
    : `${segundos} s`;
};

const temProblema = (lote: PrecaturMigracaoLote) =>
  lote.status === 'COM_ERROS' ||
  lote.status === 'FALHOU' ||
  (lote.negociosErro ?? 0) > 0 ||
  (lote.arquivosErro ?? 0) > 0;

type PrecaturMigracaoLoteTabelaProps = {
  lotes: PrecaturMigracaoLote[];
};

export const PrecaturMigracaoLoteTabela = ({
  lotes,
}: PrecaturMigracaoLoteTabelaProps) => {
  const [filtro, setFiltro] = useState<Filtro>('TODOS');
  const [aberto, setAberto] = useState<string | null>(null);

  const visiveis =
    filtro === 'COM_PROBLEMA' ? lotes.filter(temProblema) : lotes;

  return (
    <>
      <StyledFiltros>
        <StyledFiltro
          isActive={filtro === 'TODOS'}
          onClick={() => setFiltro('TODOS')}
        >
          Todos ({lotes.length})
        </StyledFiltro>
        <StyledFiltro
          isActive={filtro === 'COM_PROBLEMA'}
          onClick={() => setFiltro('COM_PROBLEMA')}
        >
          Com erro ({lotes.filter(temProblema).length})
        </StyledFiltro>
      </StyledFiltros>
      {visiveis.length === 0 ? (
        <StyledVazio>Nenhum lote nesta lista.</StyledVazio>
      ) : (
        <StyledTabela>
          <thead>
            <tr>
              <th>Lote</th>
              <th>Funil</th>
              <th>Status</th>
              <th>Negócios</th>
              <th>Comentários</th>
              <th>Arquivos</th>
              <th>Volume</th>
              <th>Duração</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((lote) => {
              const status = lote.status ?? 'PENDENTE';
              const temErros = isDefined(lote.erros) && lote.erros !== '';

              return (
                <tr key={lote.id}>
                  <td>{lote.name ?? `Lote ${lote.numero}`}</td>
                  <td>{lote.funil ?? '—'}</td>
                  <td>
                    <StyledStatus cor={STATUS_COR[status]}>
                      {STATUS_LABEL[status]}
                    </StyledStatus>
                    {temErros && (
                      <div>
                        <StyledErrosBotao
                          onClick={() =>
                            setAberto(aberto === lote.id ? null : lote.id)
                          }
                        >
                          {aberto === lote.id ? 'Esconder erros' : 'Ver erros'}
                        </StyledErrosBotao>
                        {aberto === lote.id && (
                          <StyledErros>{lote.erros}</StyledErros>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    {numero(lote.negociosOk)} / {numero(lote.negociosTotal)}
                    {(lote.negociosErro ?? 0) > 0 &&
                      ` · ${numero(lote.negociosErro)} erro`}
                  </td>
                  <td>{numero(lote.comentarios)}</td>
                  <td>
                    {numero(lote.arquivos)}
                    {(lote.arquivosErro ?? 0) > 0 &&
                      ` · ${numero(lote.arquivosErro)} erro`}
                  </td>
                  <td>{formatPrecaturMigracaoBytes(lote.bytes ?? 0)}</td>
                  <td>{duracao(lote)}</td>
                </tr>
              );
            })}
          </tbody>
        </StyledTabela>
      )}
    </>
  );
};
