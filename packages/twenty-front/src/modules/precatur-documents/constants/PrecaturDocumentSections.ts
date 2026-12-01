export type PrecaturDocumentSection = {
  key: string;
  title: string;
  // Área responsável por juntar estes documentos (aparece no título do bloco)
  area: 'Comercial' | 'Jurídico';
  // Valores do campo "tipoDocumento" do anexo, na ordem em que aparecem
  documentTypes: readonly string[];
};

// Precatur: a aba Arquivos é uma lista de conferência por área. Cada bloco já
// traz os documentos esperados (vazios) e eles se preenchem ao anexar. O que
// não estiver aqui (tipo "Outro" ou sem tipo) cai em "Outros documentos".
export const PRECATUR_DOCUMENT_SECTIONS: readonly PrecaturDocumentSection[] = [
  {
    key: 'documentos-pessoais',
    title: 'Documentos pessoais',
    area: 'Comercial',
    documentTypes: [
      'DOCUMENTO_PESSOAL',
      'COMPROVANTE_RESIDENCIA',
      'CERTIDAO_CIVIL',
    ],
  },
  {
    key: 'processo',
    title: 'Processo do precatório',
    area: 'Comercial',
    documentTypes: ['PROCESSO_PRECATORIO'],
  },
  {
    key: 'pecas-do-precatorio',
    title: 'Peças do precatório',
    area: 'Jurídico',
    documentTypes: [
      'OFICIO_REQUISITORIO',
      'SENTENCA_ACORDAO',
      'DECISAO_HOMOLOGACAO',
      'CALCULO',
      'PETICAO',
    ],
  },
  {
    key: 'certidoes-fiscal',
    title: 'Certidões e fiscal',
    area: 'Jurídico',
    documentTypes: ['CERTIDAO', 'ESPELHO_FISCAL'],
  },
  {
    key: 'contratos',
    title: 'Contratos',
    area: 'Jurídico',
    documentTypes: ['CONTRATO_HONORARIOS', 'CONTRATO_CESSAO'],
  },
  {
    key: 'pagamento',
    title: 'Pagamento',
    area: 'Comercial',
    documentTypes: ['COMPROVANTE_PAGAMENTO'],
  },
];
