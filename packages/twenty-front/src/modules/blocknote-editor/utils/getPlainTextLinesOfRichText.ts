import type { PartialBlock } from '@blocknote/core';
import { isUndefinedOrNull } from '~/utils/isUndefinedOrNull';

type InlineNode = {
  type?: string;
  text?: string;
  href?: string;
  content?: unknown;
  rows?: { cells?: unknown[] }[];
};

const getInlineText = (content: unknown): string => {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map(getInlineText).join('');
  }
  if (isUndefinedOrNull(content) || typeof content !== 'object') {
    return '';
  }
  const node = content as InlineNode;
  // tabela: uma célula depois da outra, separadas por " | ", linhas por "; "
  if (node.type === 'tableContent' && Array.isArray(node.rows)) {
    return node.rows
      .map((row) =>
        (Array.isArray(row?.cells) ? row.cells : [])
          .map((cell) => getInlineText(cell).trim())
          .join(' | '),
      )
      .join('; ');
  }
  if (typeof node.text === 'string') {
    return node.text;
  }
  // link: o texto visível fica em content; sem ele, o endereço
  const linkText = getInlineText(node.content);
  if (linkText !== '') {
    return linkText;
  }
  return typeof node.href === 'string' ? node.href : '';
};

// Precatur: uma linha por bloco (parágrafo, item de lista, tabela...), incluindo
// blocos aninhados; linhas vazias são descartadas
export const getPlainTextLinesOfRichText = (
  blocks: PartialBlock[] | null | undefined,
): string[] => {
  if (!Array.isArray(blocks)) {
    return [];
  }

  return blocks.flatMap((block) => {
    if (isUndefinedOrNull(block)) {
      return [];
    }
    const line = getInlineText(block.content).trim();
    const children = getPlainTextLinesOfRichText(
      block.children as PartialBlock[] | undefined,
    );
    return line === '' ? children : [line, ...children];
  });
};
