import { render, screen } from '@testing-library/react';

import { Chip } from '@ui/data-display/Chip/Chip';

const mockOverflowingTextProps: Array<{ displayedMaxRows?: number }> = [];

jest.mock(
  '@ui/surfaces/OverflowingTextWithTooltip/OverflowingTextWithTooltip',
  () => ({
    OverflowingTextWithTooltip: (props: {
      text: string;
      displayedMaxRows?: number;
    }) => {
      mockOverflowingTextProps.push(props);

      return <span>{props.text}</span>;
    },
  }),
);

// Os estilos SCSS viram o próprio nome da classe no Jest (__mocks__/styleMock.js).
describe('Chip labelMaxRows', () => {
  beforeEach(() => {
    mockOverflowingTextProps.length = 0;
  });

  it('keeps the single-line chip when labelMaxRows is not given', () => {
    render(<Chip label="Precatório" />);

    expect(screen.getByTestId('chip')).not.toHaveClass('multilineLabel');
    expect(mockOverflowingTextProps[0].displayedMaxRows).toBeUndefined();
  });

  // As células de tabela passam displayedMaxRows = 1: o chip não pode mudar.
  it('keeps the single-line chip when labelMaxRows is 1', () => {
    render(<Chip label="Precatório" labelMaxRows={1} />);

    expect(screen.getByTestId('chip')).not.toHaveClass('multilineLabel');
    expect(mockOverflowingTextProps[0].displayedMaxRows).toBeUndefined();
  });

  it('wraps the label when labelMaxRows is greater than 1', () => {
    render(<Chip label="Precatório" labelMaxRows={3} />);

    expect(screen.getByTestId('chip')).toHaveClass('multilineLabel');
    expect(mockOverflowingTextProps[0].displayedMaxRows).toBe(3);
  });
});
