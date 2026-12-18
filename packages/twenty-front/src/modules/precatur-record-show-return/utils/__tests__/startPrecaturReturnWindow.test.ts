import { startPrecaturReturnWindow } from '@/precatur-record-show-return/utils/startPrecaturReturnWindow';

const BOARD_ID = 'scroll-wrapper-scroll-wrapper-record-board-test';

describe('startPrecaturReturnWindow', () => {
  let element: HTMLDivElement;
  let stop: (() => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    element = document.createElement('div');
    element.id = BOARD_ID;
    document.body.appendChild(element);
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    element.remove();
    jest.useRealTimers();
  });

  it('aplica a rolagem e reaplica se o quadro voltar ao topo', () => {
    stop = startPrecaturReturnWindow({
      scrollPositions: { [BOARD_ID]: { top: 600, left: 730 } },
      onEnd: jest.fn(),
    });

    expect(element.scrollTop).toBe(600);
    expect(element.scrollLeft).toBe(730);

    element.scrollTop = 0;
    element.scrollLeft = 0;
    jest.advanceTimersByTime(100);

    expect(element.scrollTop).toBe(600);
    expect(element.scrollLeft).toBe(730);
  });

  it('espera a área rolável aparecer', () => {
    element.remove();
    stop = startPrecaturReturnWindow({
      scrollPositions: { [BOARD_ID]: { top: 600, left: 0 } },
      onEnd: jest.fn(),
    });

    jest.advanceTimersByTime(2000);
    document.body.appendChild(element);
    jest.advanceTimersByTime(100);

    expect(element.scrollTop).toBe(600);
  });

  it('termina quando o usuário mexe na tela, avisando uma vez', () => {
    const onEnd = jest.fn();
    stop = startPrecaturReturnWindow({
      scrollPositions: { [BOARD_ID]: { top: 600, left: 0 } },
      onEnd,
    });

    window.dispatchEvent(new Event('wheel'));
    window.dispatchEvent(new Event('pointerdown'));
    element.scrollTop = 50;
    jest.advanceTimersByTime(500);

    expect(element.scrollTop).toBe(50);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('termina depois de a rolagem ficar no lugar por 1 s', () => {
    const onEnd = jest.fn();
    stop = startPrecaturReturnWindow({
      scrollPositions: { [BOARD_ID]: { top: 600, left: 0 } },
      onEnd,
    });

    jest.advanceTimersByTime(1200);

    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('termina no tempo máximo mesmo sem achar a área rolável', () => {
    element.remove();
    const onEnd = jest.fn();
    stop = startPrecaturReturnWindow({
      scrollPositions: { [BOARD_ID]: { top: 600, left: 0 } },
      onEnd,
    });

    jest.advanceTimersByTime(7000);
    expect(onEnd).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1200);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('sem rolagem guardada, termina logo (a volta pendente não fica valendo)', () => {
    const onEnd = jest.fn();
    stop = startPrecaturReturnWindow({ scrollPositions: {}, onEnd });

    jest.advanceTimersByTime(1200);

    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
