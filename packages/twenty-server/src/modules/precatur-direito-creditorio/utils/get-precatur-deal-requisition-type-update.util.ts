import { PRECATUR_DIREITO_CREDITORIO } from 'src/modules/precatur-direito-creditorio/constants/precatur-direito-creditorio.constants';

// Novo valor de "Precatório / RPV" do negócio (null = não mexe):
//  - análise entrou em "Direito creditório": vira Direito creditório, seja o
//    que for que o comercial tinha marcado;
//  - direito creditório virou precatório: vira Precatório, mas só se ainda
//    estava Direito creditório ou vazio (RPV marcado à mão fica).
export const getPrecaturDealRequisitionTypeUpdate = (
  event: 'analysisEnteredCreditRight' | 'direitoBecamePrecatorio',
  currentValue: string | null,
): string | null => {
  const creditRight =
    PRECATUR_DIREITO_CREDITORIO.dealRequisitionTypeCreditRight;
  const precatorio = PRECATUR_DIREITO_CREDITORIO.dealRequisitionTypePrecatorio;

  if (event === 'analysisEnteredCreditRight') {
    return currentValue === creditRight ? null : creditRight;
  }

  return currentValue === null || currentValue === creditRight
    ? precatorio
    : null;
};
