export type PrecaturDocumentSection = {
  key: string;
  title: string;
  // Área responsável por juntar estes documentos (cabeçalho acima dos blocos)
  area: 'Comercial' | 'Jurídico';
  // Valores do campo "tipoDocumento" do anexo, na ordem em que aparecem
  documentTypes: readonly string[];
};

// Precatur: a aba Arquivos é uma lista de conferência por área e, dentro de
// cada área, por etapa (blocos como as seções da aba Início). Cada bloco já
// traz os documentos esperados (vazios) e eles se preenchem ao anexar. O que
// não estiver aqui (genéricos como "Cálculo" e "Certidão", tipo "Outro" ou sem
// tipo) cai em "Outros".
export const PRECATUR_DOCUMENT_SECTIONS: readonly PrecaturDocumentSection[] = [
  {
    key: 'comercial-documentos-pessoais',
    title: 'Documentos pessoais',
    area: 'Comercial',
    documentTypes: [
      'DOCUMENTO_PESSOAL',
      'COMPROVANTE_RESIDENCIA',
      'CERTIDAO_CIVIL',
    ],
  },
  {
    key: 'comercial-due',
    title: 'Due',
    area: 'Comercial',
    documentTypes: ['PROCESSO_PRECATORIO', 'ESPELHO_FISCAL'],
  },
  {
    key: 'juridico-pre-analise',
    title: 'Pré-análise',
    area: 'Jurídico',
    // "Processo" = autos do processo (o "Anexo - Processo" do Bitrix), base
    // da pré-análise; não confundir com o "Processo de precatório" da Due
    documentTypes: [
      'PROCESSO',
      'OFICIO_REQUISITORIO',
      'SENTENCA_ACORDAO',
      'DECISAO_HOMOLOGACAO',
      'CALCULO_HOMOLOGADO',
      'CONTRATO_HONORARIOS',
      'CALCULO_ATUALIZADO',
    ],
  },
  {
    // Mesmas certidões (e na mesma ordem) da seção "Certidões" da aba Início
    key: 'juridico-due',
    title: 'Due',
    area: 'Jurídico',
    documentTypes: [
      'CERTIDAO_UNIAO',
      'CERTIDAO_ESTADUAL',
      'CERTIDAO_MUNICIPAL',
      'CERTIDAO_TRABALHISTA',
      'CERTIDAO_JUSTICA_FEDERAL',
      'CERTIDAO_JUSTICA_ESTADUAL_1G',
      'CERTIDAO_JUSTICA_ESTADUAL_2G',
    ],
  },
  {
    key: 'juridico-analise-definitiva',
    title: 'Análise definitiva',
    area: 'Jurídico',
    documentTypes: ['PARECER_JURIDICO'],
  },
  {
    // Peças da etapa "Documentação" da análise (10/12/2026)
    key: 'juridico-documentacao',
    title: 'Documentação',
    area: 'Jurídico',
    documentTypes: [
      'PAPER',
      'MINUTA_ESCRITURA_PUBLICA',
      'MINUTA_CONTRATO_PARTICULAR',
      'PETICAO_HOMOLOGACAO',
    ],
  },
  {
    // Depois do Fechado: o Pagamento só vai para "Pago" com o comprovante e o
    // traslado anexados (regra de etapa do Pagamento, 10/12/2026). Ordem do
    // Financeiro (16/12/2026): contrato assinado, traslado, comprovante; os
    // dados bancários (comprovante da conta do cedente) ficam por último
    key: 'juridico-cessao-pagamento',
    title: 'Cessão e pagamento',
    area: 'Jurídico',
    documentTypes: [
      'CONTRATO_PARTICULAR_ASSINADO',
      'TRASLADO',
      'COMPROVANTE_PAGAMENTO',
      'DADOS_BANCARIOS',
    ],
  },
];
