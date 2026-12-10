import type { PartialBlock } from '@blocknote/core';
import { isUndefinedOrNull } from '~/utils/isUndefinedOrNull';

type InlineContent = { text?: string; link?: string; content?: unknown };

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
  const inline = content as InlineContent;
  if (typeof inline.text === 'string') {
    return inline.text;
  }
  // link: o texto visível fica em content; sem ele, o endereço
  if (!isUndefinedOrNull(inline.content)) {
    return getInlineText(inline.content);
  }
  return typeof inline.link === 'string' ? inline.link : '';
};

// Uma linha por bloco (parágrafo, item de lista...), incluindo blocos aninhados;
// linhas vazias são descartadas
export const getPlainTextLinesOfRichText = (
  blocks: PartialBlock[] | null,
): string[] => {
  if (blocks === null) {
    return [];
  }

  return blocks.flatMap((block) => {
    const line = getInlineText(block.content).trim();
    const children = getPlainTextLinesOfRichText(
      (block.children as PartialBlock[] | undefined) ?? null,
    );
    return line === '' ? children : [line, ...children];
  });
};
