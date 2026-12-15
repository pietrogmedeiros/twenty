// Precatur: "Honorários contratuais (R$)" da Análise jurídica vem da
// pré-análise (memorial da calculadora: % × valor BRUTO atualizado) ou é
// digitado pelo advogado quando a conta foi feita fora da calculadora. Não dá
// para calcular no CRM: o "Cálculo atualizado" já é o LÍQUIDO, com PSS, IR e
// os próprios honorários descontados. Editável na tela desde o script
// twenty_local_honorarios_editavel.py.
//
// dealFees (14/12/2026): o mesmo valor no Negócio, de mão dupla com a análise
// (precatur-shared-fields), para o comercial editar sem abrir a análise.
export const PRECATUR_HONORARIOS_FIELDS = {
  fees: 'honorariosContratuaisValor',
  dealFees: 'analiseHonorariosValor',
} as const;
