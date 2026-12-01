import { PrecaturMigracaoLoteTabela } from '@/precatur-migracao/components/PrecaturMigracaoLoteTabela';
import { PrecaturMigracaoResumoPainel } from '@/precatur-migracao/components/PrecaturMigracaoResumoPainel';
import { useIsPrecaturMigracaoEnabled } from '@/precatur-migracao/hooks/useIsPrecaturMigracaoEnabled';
import { usePrecaturMigracaoLotes } from '@/precatur-migracao/hooks/usePrecaturMigracaoLotes';
import { summarizePrecaturMigracao } from '@/precatur-migracao/utils/summarizePrecaturMigracao';
import { PageCardHeader } from '@/ui/layout/page/components/PageCardHeader';
import { PageCardLayout } from '@/ui/layout/page/components/PageCardLayout';
import { PageTitle } from '@/ui/utilities/page-title/components/PageTitle';
import { styled } from '@linaria/react';
import { useMemo } from 'react';
import { IconDatabase } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const TITULO = 'Migração Bitrix';

const StyledConteudo = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[6]};
  min-height: 0;
  overflow-y: auto;
  padding: ${themeCssVariables.spacing[6]};
`;

const StyledSecao = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
`;

const StyledSecaoTitulo = styled.h2`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  margin: 0;
`;

const StyledAviso = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex: 1;
  font-size: ${themeCssVariables.font.size.md};
  justify-content: center;
  padding: ${themeCssVariables.spacing[6]};
  text-align: center;
`;

const PrecaturMigracao = () => {
  const { lotes, loading } = usePrecaturMigracaoLotes();
  const resumo = useMemo(() => summarizePrecaturMigracao(lotes), [lotes]);

  if (loading && lotes.length === 0) {
    return <StyledAviso>Carregando os lotes…</StyledAviso>;
  }

  if (resumo.situacao === 'SEM_LOTES') {
    return (
      <StyledAviso>
        Nenhum lote planejado ainda.
        <br />O script de migração cria os lotes ao começar.
      </StyledAviso>
    );
  }

  return (
    <StyledConteudo>
      <PrecaturMigracaoResumoPainel resumo={resumo} />
      <StyledSecao>
        <StyledSecaoTitulo>Lotes</StyledSecaoTitulo>
        <PrecaturMigracaoLoteTabela lotes={lotes} />
      </StyledSecao>
    </StyledConteudo>
  );
};

export const PrecaturMigracaoPage = () => {
  const isEnabled = useIsPrecaturMigracaoEnabled();

  return (
    <PageCardLayout
      header={
        <PageCardHeader icon={<IconDatabase size={16} />} title={TITULO} />
      }
    >
      <PageTitle title={TITULO} />
      {isEnabled ? (
        <PrecaturMigracao />
      ) : (
        <StyledAviso>
          A migração ainda não foi preparada neste workspace.
        </StyledAviso>
      )}
    </PageCardLayout>
  );
};
