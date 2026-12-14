// Lista de tarefas filtrada por "responsável = eu" (filtro na URL, o mesmo
// formato que o Twenty usa ao compartilhar uma visão filtrada)
export const buildPrecaturMyTasksPath = (workspaceMemberId: string) =>
  `/objects/tasks?${new URLSearchParams({
    'filter[assignee][IS][selectedRecordIds][0]': workspaceMemberId,
  }).toString()}`;
