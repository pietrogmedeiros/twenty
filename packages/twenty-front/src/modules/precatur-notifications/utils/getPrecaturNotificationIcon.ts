import {
  IconArrowBackUp,
  IconBell,
  IconCheckbox,
  IconMessageCircle,
} from 'twenty-ui/icon';

export const getPrecaturNotificationIcon = (tipo: string | null) => {
  switch (tipo) {
    case 'MENCAO':
      return IconMessageCircle;
    case 'RESPOSTA':
      return IconArrowBackUp;
    case 'TAREFA_ATRIBUIDA':
    case 'TAREFA_PRAZO':
    case 'TAREFA_ATRASADA':
      return IconCheckbox;
    default:
      return IconBell;
  }
};
