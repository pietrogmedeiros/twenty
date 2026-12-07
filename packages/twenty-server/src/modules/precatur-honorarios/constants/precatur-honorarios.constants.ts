// Precatur: "Honorários contratuais (R$)" da Análise jurídica vem da
// pré-análise (memorial da calculadora: % × valor BRUTO atualizado). Não dá
// para calcular no CRM: o "Cálculo atualizado" já é o LÍQUIDO, com PSS, IR e
// os próprios honorários descontados. Campo criado pelo script
// twenty_local_honorarios.py já "não editável na tela".
export const PRECATUR_HONORARIOS_FIELDS = {
  fees: 'honorariosContratuaisValor',
} as const;
