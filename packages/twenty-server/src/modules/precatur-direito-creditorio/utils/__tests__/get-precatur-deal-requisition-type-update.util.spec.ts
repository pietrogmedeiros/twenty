import { getPrecaturDealRequisitionTypeUpdate } from 'src/modules/precatur-direito-creditorio/utils/get-precatur-deal-requisition-type-update.util';

describe('getPrecaturDealRequisitionTypeUpdate', () => {
  it('should mark the deal as credit right when the analysis enters the stage', () => {
    expect(
      getPrecaturDealRequisitionTypeUpdate('analysisEnteredCreditRight', null),
    ).toBe('DIREITO_CREDITORIO');
    expect(
      getPrecaturDealRequisitionTypeUpdate(
        'analysisEnteredCreditRight',
        'PRECATORIO',
      ),
    ).toBe('DIREITO_CREDITORIO');
    expect(
      getPrecaturDealRequisitionTypeUpdate(
        'analysisEnteredCreditRight',
        'DIREITO_CREDITORIO',
      ),
    ).toBeNull();
  });

  it('should turn into precatório only from credit right or empty', () => {
    expect(
      getPrecaturDealRequisitionTypeUpdate(
        'direitoBecamePrecatorio',
        'DIREITO_CREDITORIO',
      ),
    ).toBe('PRECATORIO');
    expect(
      getPrecaturDealRequisitionTypeUpdate('direitoBecamePrecatorio', null),
    ).toBe('PRECATORIO');
    expect(
      getPrecaturDealRequisitionTypeUpdate('direitoBecamePrecatorio', 'RPV'),
    ).toBeNull();
    expect(
      getPrecaturDealRequisitionTypeUpdate(
        'direitoBecamePrecatorio',
        'PRECATORIO',
      ),
    ).toBeNull();
  });
});
