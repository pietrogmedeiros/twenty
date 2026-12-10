import { useContext } from 'react';

import { useRichTextFieldDisplay } from '@/object-record/record-field/ui/meta-types/hooks/useRichTextFieldDisplay';
import { getFirstNonEmptyLineOfRichText } from '@/blocknote-editor/utils/getFirstNonEmptyLineOfRichText';
import { getPlainTextLinesOfRichText } from '@/blocknote-editor/utils/getPlainTextLinesOfRichText';
import { parseInitialBlocknote } from '@/blocknote-editor/utils/parseInitialBlocknote';
import { FieldContext } from '@/object-record/record-field/ui/contexts/FieldContext';
import { TextDisplay } from '@/ui/field/display/components/TextDisplay';
import { isDefined } from 'twenty-shared/utils';

export const RichTextFieldDisplay = () => {
  const { fieldValue } = useRichTextFieldDisplay();
  const { displayedMaxRows } = useContext(FieldContext);

  const blocks = parseInitialBlocknote(fieldValue?.blocknote) ?? null;

  // Precatur: onde a célula aceita várias linhas (displayedMaxRows > 1, ex.:
  // cartão de campos escolhidos), mostra o texto todo, linha por linha, em vez
  // de só a primeira linha. Tabela (1) e kanban (sem valor): como no original
  if (isDefined(displayedMaxRows) && displayedMaxRows > 1) {
    return (
      <TextDisplay
        text={getPlainTextLinesOfRichText(blocks).join('\n')}
        displayedMaxRows={displayedMaxRows}
      />
    );
  }

  return (
    <div>
      <span>{getFirstNonEmptyLineOfRichText(blocks)}</span>
    </div>
  );
};
