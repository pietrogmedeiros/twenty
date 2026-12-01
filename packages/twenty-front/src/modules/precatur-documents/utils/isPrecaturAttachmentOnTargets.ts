import { getActivityTargetObjectFieldIdName } from '@/activities/utils/getActivityTargetObjectFieldIdName';
import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';

// O anexo aponta para algum destes registros? (campo target<Objeto>Id, o mesmo
// que o servidor usa para contar os documentos do caso)
export const isPrecaturAttachmentOnTargets = (
  attachment: object,
  targets: ActivityTargetableObject[],
) =>
  targets.some(
    (target) =>
      (attachment as Record<string, unknown>)[
        getActivityTargetObjectFieldIdName({
          nameSingular: target.targetObjectNameSingular,
        })
      ] === target.id,
  );
