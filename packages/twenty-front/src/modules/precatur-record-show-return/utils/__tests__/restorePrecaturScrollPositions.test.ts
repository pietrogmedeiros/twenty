import { restorePrecaturScrollPositions } from '@/precatur-record-show-return/utils/restorePrecaturScrollPositions';

const BOARD_ID = 'scroll-wrapper-scroll-wrapper-record-board-test';

describe('restorePrecaturScrollPositions', () => {
  let element: HTMLDivElement;

  beforeEach(() => {
    jest.useFakeTimers();
    element = document.createElement('div');
    element.id = BOARD_ID;
    document.body.appendChild(element);
  });

  afterEach(() => {
    element.remove();
    jest.useRealTimers();
  });

  it('aplica a rolagem e reaplica se o quadro voltar ao topo', () => {
    const stop = restorePrecaturScrollPositions({
      [BOARD_ID]: { top: 600, left: 730 },
    });

    expect(element.scrollTop).toBe(600);
    expect(element.scrollLeft).toBe(730);

    element.scrollTop = 0;
    element.scrollLeft = 0;
    jest.advanceTimersByTime(100);

    expect(element.scrollTop).toBe(600);
    expect(element.scrollLeft).toBe(730);

    stop();
  });

  it('para de reaplicar quando o usuário mexe na tela', () => {
    restorePrecaturScrollPositions({ [BOARD_ID]: { top: 600, left: 0 } });

    window.dispatchEvent(new Event('wheel'));
    element.scrollTop = 50;
    jest.advanceTimersByTime(500);

    expect(element.scrollTop).toBe(50);
  });

  it('para de reaplicar depois do tempo limite', () => {
    restorePrecaturScrollPositions({ [BOARD_ID]: { top: 600, left: 0 } });

    jest.advanceTimersByTime(3500);
    element.scrollTop = 10;
    jest.advanceTimersByTime(500);

    expect(element.scrollTop).toBe(10);
  });

  it('não faz nada quando a lista estava no topo', () => {
    element.scrollTop = 25;

    const stop = restorePrecaturScrollPositions({
      [BOARD_ID]: { top: 0, left: 0 },
    });
    jest.advanceTimersByTime(500);

    expect(element.scrollTop).toBe(25);
    stop();
  });
});
