import { isPrecaturAttachmentOnTargets } from '@/precatur-documents/utils/isPrecaturAttachmentOnTargets';

const targets = [
  { id: 'deal-1', targetObjectNameSingular: 'negociacao' },
  { id: 'folder-a', targetObjectNameSingular: 'precatorio' },
];

describe('isPrecaturAttachmentOnTargets', () => {
  it('should match an attachment on one of the targets', () => {
    expect(
      isPrecaturAttachmentOnTargets(
        { id: 'a1', targetNegociacaoId: 'deal-1' },
        targets,
      ),
    ).toBe(true);
    expect(
      isPrecaturAttachmentOnTargets(
        { id: 'a2', targetPrecatorioId: 'folder-a', targetPosCompraId: null },
        targets,
      ),
    ).toBe(true);
  });

  it('should not match an attachment only on the page record or another folder', () => {
    expect(
      isPrecaturAttachmentOnTargets(
        { id: 'a3', targetPosCompraId: 'post-1', targetNegociacaoId: null },
        targets,
      ),
    ).toBe(false);
    expect(
      isPrecaturAttachmentOnTargets(
        { id: 'a4', targetPrecatorioId: 'folder-other' },
        targets,
      ),
    ).toBe(false);
  });
});
