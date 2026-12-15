import { getPrecaturChatReactionPickerPlacement } from '@/precatur-chat/utils/getPrecaturChatReactionPickerPlacement';

const withTop = (element: HTMLElement, top: number) => {
  element.getBoundingClientRect = () => ({ top }) as DOMRect;

  return element;
};

const buildList = ({
  listTop,
  anchorTop,
}: {
  listTop: number;
  anchorTop: number;
}) => {
  const list = withTop(document.createElement('div'), listTop);
  const row = document.createElement('div');
  const anchor = withTop(document.createElement('div'), anchorTop);

  list.style.overflowY = 'auto';
  list.appendChild(row);
  row.appendChild(anchor);
  document.body.appendChild(list);

  return anchor;
};

describe('getPrecaturChatReactionPickerPlacement', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('should open above when there is room inside the list', () => {
    expect(
      getPrecaturChatReactionPickerPlacement(
        buildList({ listTop: 100, anchorTop: 300 }),
      ),
    ).toBe('above');
  });

  it('should open below for a message at the top of the list', () => {
    expect(
      getPrecaturChatReactionPickerPlacement(
        buildList({ listTop: 100, anchorTop: 120 }),
      ),
    ).toBe('below');
  });

  it('should open below when the list starts above the window', () => {
    expect(
      getPrecaturChatReactionPickerPlacement(
        buildList({ listTop: -500, anchorTop: 10 }),
      ),
    ).toBe('below');
  });

  it('should use the window top when there is no scrolling list', () => {
    const anchor = withTop(document.createElement('div'), 200);

    document.body.appendChild(anchor);

    expect(getPrecaturChatReactionPickerPlacement(anchor)).toBe('above');
  });
});
