import { getPrecaturDocumentTargets } from '@/precatur-documents/utils/getPrecaturDocumentTargets';

const target = (id: string, targetObjectNameSingular: string) => ({
  id,
  targetObjectNameSingular,
});

const canAttachToCaseObjects = (objectNameSingular: string) =>
  [
    'precatorio',
    'negociacao',
    'analiseJuridica',
    'direitoCreditorio',
    'posCompra',
  ].includes(objectNameSingular);

describe('getPrecaturDocumentTargets', () => {
  it('should read the deal and its folder on the analysis tab (canonical counting)', () => {
    const { uploadTarget, displayTargets, countedTargets } =
      getPrecaturDocumentTargets({
        targetRecord: target('analysis-1', 'analiseJuridica'),
        folderId: 'folder-a',
        linkedTargets: [
          target('analysis-1', 'analiseJuridica'),
          target('folder-a', 'precatorio'),
          target('deal-1', 'negociacao'),
          target('folder-d', 'precatorio'),
        ],
        canAttachTo: canAttachToCaseObjects,
      });

    expect(uploadTarget).toEqual(target('folder-a', 'precatorio'));
    expect(displayTargets).toEqual([
      target('folder-a', 'precatorio'),
      target('analysis-1', 'analiseJuridica'),
      target('deal-1', 'negociacao'),
      target('folder-d', 'precatorio'),
    ]);
    expect(countedTargets).toBeNull();
  });

  it('should read the analysis on the deal tab and skip what attachments cannot target', () => {
    const { uploadTarget, displayTargets, countedTargets } =
      getPrecaturDocumentTargets({
        targetRecord: target('deal-1', 'negociacao'),
        folderId: null,
        linkedTargets: [
          target('analysis-1', 'analiseJuridica'),
          target('deal-1', 'negociacao'),
        ],
        canAttachTo: (objectNameSingular) =>
          objectNameSingular !== 'analiseJuridica',
      });

    expect(uploadTarget).toEqual(target('deal-1', 'negociacao'));
    expect(displayTargets).toEqual([target('deal-1', 'negociacao')]);
    expect(countedTargets).toBeNull();
  });

  it('should keep counting everything on the precatório page', () => {
    const { uploadTarget, countedTargets } = getPrecaturDocumentTargets({
      targetRecord: target('folder-a', 'precatorio'),
      folderId: null,
      linkedTargets: [
        target('analysis-1', 'analiseJuridica'),
        target('folder-a', 'precatorio'),
      ],
      canAttachTo: canAttachToCaseObjects,
    });

    expect(uploadTarget).toEqual(target('folder-a', 'precatorio'));
    expect(countedTargets).toBeNull();
  });

  it('should upload to the deal and not count the record itself on a record without precatório', () => {
    const { uploadTarget, displayTargets, countedTargets } =
      getPrecaturDocumentTargets({
        targetRecord: target('credit-1', 'direitoCreditorio'),
        folderId: null,
        linkedTargets: [
          target('analysis-1', 'analiseJuridica'),
          target('deal-1', 'negociacao'),
        ],
        canAttachTo: canAttachToCaseObjects,
      });

    expect(uploadTarget).toEqual(target('deal-1', 'negociacao'));
    expect(displayTargets).toEqual([
      target('credit-1', 'direitoCreditorio'),
      target('analysis-1', 'analiseJuridica'),
      target('deal-1', 'negociacao'),
    ]);
    expect(countedTargets).toEqual([
      target('analysis-1', 'analiseJuridica'),
      target('deal-1', 'negociacao'),
    ]);
  });

  it("should prefer the case's precatório folder over the deal", () => {
    const { uploadTarget, countedTargets } = getPrecaturDocumentTargets({
      targetRecord: target('post-1', 'posCompra'),
      folderId: null,
      linkedTargets: [
        target('analysis-1', 'analiseJuridica'),
        target('deal-1', 'negociacao'),
        target('folder-d', 'precatorio'),
      ],
      canAttachTo: canAttachToCaseObjects,
    });

    expect(uploadTarget).toEqual(target('folder-d', 'precatorio'));
    expect(countedTargets).not.toContainEqual(target('post-1', 'posCompra'));
  });

  it("should keep uploading to the record's own precatório when it counts", () => {
    const { uploadTarget } = getPrecaturDocumentTargets({
      targetRecord: target('post-1', 'posCompra'),
      folderId: 'folder-a',
      linkedTargets: [
        target('analysis-1', 'analiseJuridica'),
        target('folder-a', 'precatorio'),
        target('deal-1', 'negociacao'),
        target('folder-d', 'precatorio'),
      ],
      canAttachTo: canAttachToCaseObjects,
    });

    expect(uploadTarget).toEqual(target('folder-a', 'precatorio'));
  });

  it("should not upload to the record's own precatório when the server would not count it", () => {
    const { uploadTarget, countedTargets } = getPrecaturDocumentTargets({
      targetRecord: target('post-1', 'posCompra'),
      folderId: 'folder-other',
      linkedTargets: [
        target('analysis-1', 'analiseJuridica'),
        target('deal-1', 'negociacao'),
      ],
      canAttachTo: canAttachToCaseObjects,
    });

    expect(uploadTarget).toEqual(target('deal-1', 'negociacao'));
    expect(countedTargets).not.toContainEqual(
      target('folder-other', 'precatorio'),
    );
  });

  it('should fall back to the record itself when the case has nothing linked', () => {
    const { uploadTarget, displayTargets, countedTargets } =
      getPrecaturDocumentTargets({
        targetRecord: target('credit-1', 'direitoCreditorio'),
        folderId: null,
        linkedTargets: [],
        canAttachTo: canAttachToCaseObjects,
      });

    expect(uploadTarget).toEqual(target('credit-1', 'direitoCreditorio'));
    expect(displayTargets).toEqual([target('credit-1', 'direitoCreditorio')]);
    expect(countedTargets).toBeNull();
  });
});
