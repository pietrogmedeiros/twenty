import { getPrecaturReturnNavigationPath } from '@/precatur-record-show-return/utils/getPrecaturReturnNavigationPath';
import { isPrecaturReturnPathMatch } from '@/precatur-record-show-return/utils/isPrecaturReturnPathMatch';
import {
  buildPrecaturTestReturnLocation,
  PRECATUR_TEST_VIEW_ID,
} from '~/testing/mock-data/precaturReturnLocation';

describe('isPrecaturReturnPathMatch', () => {
  const returnLocation = buildPrecaturTestReturnLocation(
    '/objects/negociacoes',
  );

  it('casa a mesma lista com ou sem ?viewId', () => {
    expect(
      isPrecaturReturnPathMatch({
        returnLocation,
        pathname: '/objects/negociacoes',
        search: '',
      }),
    ).toBe(true);
    expect(
      isPrecaturReturnPathMatch({
        returnLocation,
        pathname: '/objects/negociacoes',
        search: `?viewId=${PRECATUR_TEST_VIEW_ID}`,
      }),
    ).toBe(true);
  });

  it('não casa outra visão nem outra lista', () => {
    expect(
      isPrecaturReturnPathMatch({
        returnLocation,
        pathname: '/objects/negociacoes',
        search: '?viewId=outra',
      }),
    ).toBe(false);
    expect(
      isPrecaturReturnPathMatch({
        returnLocation,
        pathname: '/objects/pessoas',
        search: '',
      }),
    ).toBe(false);
  });
});

describe('getPrecaturReturnNavigationPath', () => {
  it('fixa a visão de origem quando a URL não a tinha', () => {
    expect(
      getPrecaturReturnNavigationPath(
        buildPrecaturTestReturnLocation('/objects/negociacoes'),
      ),
    ).toBe(`/objects/negociacoes?viewId=${PRECATUR_TEST_VIEW_ID}`);
  });

  it('mantém a URL que já dizia a visão', () => {
    expect(
      getPrecaturReturnNavigationPath(
        buildPrecaturTestReturnLocation('/objects/negociacoes?viewId=v9'),
      ),
    ).toBe('/objects/negociacoes?viewId=v9');
  });
});
