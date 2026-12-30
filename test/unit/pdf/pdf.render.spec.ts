import { PdfService } from '../../../src/modules/pdf/pdf.service';
import { aRecipe, PNG_1X1, WEBP_1X1 } from '../../support/builders';

describe('PdfService - generación real', () => {
  const service = new PdfService();

  it.each([
    ['sin foto', {}],
    ['con portada PNG', { photos: [{ base64Data: PNG_1X1, extension: 'png' }] }],
    ['con portada WEBP', { photos: [{ base64Data: WEBP_1X1, extension: 'webp' }] }],
    ['con una portada dañada', { photos: [{ base64Data: 'bm8gZXMgaW1hZ2Vu', extension: 'jpg' }] }],
    ['con formato y alérgenos', { steps: [{ order: 0, content: '**a** *b* ~~c~~', timerSeconds: 90 }] }],
  ])('genera un PDF válido %s', async (_caso, override) => {
    // Arrange
    const recipe = aRecipe(override);
    // Act
    const buffer = await service.generateRecipePdf(recipe);
    // Assert
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(buffer.length).toBeGreaterThan(1000);
  });
});
