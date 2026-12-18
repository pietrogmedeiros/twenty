import { CoreObjectNameSingular } from 'twenty-shared/types';

// Páginas abertas pela rota de card que não são um card de lista: painel e
// workflows têm modo de edição próprio, e um Esc ali não pode sair da página.
export const PRECATUR_OBJECTS_WITHOUT_RETURN: string[] = [
  CoreObjectNameSingular.Dashboard,
  CoreObjectNameSingular.Workflow,
  CoreObjectNameSingular.WorkflowVersion,
  CoreObjectNameSingular.WorkflowRun,
];
