import { Logger } from '@nestjs/common';
import sharp from 'sharp';
import { PdfService } from '../../../src/modules/pdf/pdf.service';
import { aRecipe, PNG_1X1, WEBP_1X1 } from '../../support/builders';

const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c17c53' } });
const withPhoto = (base64Data: string) => aRecipe({ photos: [{ base64Data, extension: 'jpg' }] });
const sizeOf = async (dataUri: string) => {
  const { format, width, height } = await sharp(Buffer.from(dataUri.split(',')[1], 'base64')).metadata();
  return { format, width, height };
};

describe('PdfService - contenido del documento', () => {
  let service: any;
  const contentOf = (recipe: any, cover: string | null = null) =>
    JSON.stringify(service.buildDocDefinition(recipe, cover).content);

  beforeEach(() => {
    service = new PdfService();
  });

  it('incluye nombre, categoría, porciones, ingredientes, alérgenos y pasos', () => {
    // Arrange
    const recipe = aRecipe({
      description: 'De la abuela',
      prepTimeMinutes: 10,
      cookTimeMinutes: 40,
      ingredients: [{ order: 0, quantity: 1, ingredient: { name: 'Leche' }, measure: { abbreviation: 'l' }, allergens: [{ name: 'Lácteos', emoji: '🥛' }] }],
      steps: [{ order: 0, content: 'Hornear', timerSeconds: 600 }],
    });
    // Act
    const text = contentOf(recipe);
    // Assert
    for (const expected of ['Pan casero', 'PANADERÍA', '4 porciones', 'De la abuela', 'Prep 10', 'Cocción 40', 'Leche', '(Lácteos)', 'Hornear', 'Temporizador: 10 min']) {
      expect(text).toContain(expected);
    }
    for (const emoji of ['🥛', '⏱', '🔥']) expect(text).not.toContain(emoji);
  });

  it('funciona con una receta mínima (sin colecciones ni categoría)', () => {
    // Arrange
    const recipe = aRecipe({ category: undefined, photos: undefined, ingredients: undefined, steps: undefined });
    // Act
    const text = contentOf(recipe);
    // Assert
    expect(text).toContain('Pan casero');
    expect(text).not.toContain('"image"');
  });

  it('coloca la portada preparada', () => {
    // Arrange
    const cover = 'data:image/jpeg;base64,abc';
    // Act
    const text = contentOf(aRecipe(), cover);
    // Assert
    expect(text).toContain(cover);
  });

  it('ordena los pasos por order', () => {
    // Arrange
    const recipe = aRecipe({ steps: [{ order: 1, content: 'SEGUNDO' }, { order: 0, content: 'PRIMERO' }] });
    // Act
    const text = contentOf(recipe);
    // Assert
    expect(text.indexOf('PRIMERO')).toBeLessThan(text.indexOf('SEGUNDO'));
  });

  it('muestra los caracteres < > del nombre, la descripción y los ingredientes', () => {
    // Arrange
    const recipe = aRecipe({
      name: 'Sopa &lt;3',
      description: 'a &gt; b',
      ingredients: [{ order: 0, quantity: 1, freeTextName: 'Sal &lt;fina&gt;', allergens: [] }],
    });
    // Act
    const text = contentOf(recipe);
    // Assert
    for (const expected of ['Sopa <3', 'a > b', 'Sal <fina>']) expect(text).toContain(expected);
  });

  it.each([
    ['**negrita**', [{ text: 'negrita', bold: true }]],
    ['*cursiva*', [{ text: 'cursiva', italics: true }]],
    ['~~no~~', [{ text: 'no', decoration: 'lineThrough' }]],
    ['***ambas***', [{ text: 'ambas', bold: true, italics: true }]],
    ['a **b** c', [{ text: 'a ' }, { text: 'b', bold: true }, { text: ' c' }]],
    ['*a **b***', [{ text: 'a ', italics: true }, { text: 'b', italics: true, bold: true }]],
    ['*uno **dos** tres*', [{ text: 'uno ', italics: true }, { text: 'dos', italics: true, bold: true }, { text: ' tres', italics: true }]],
    ['2 * 3 * 4', [{ text: '2 * 3 * 4' }]],
    ['sin cerrar **', [{ text: 'sin cerrar **' }]],
    ['', []],
  ])('[BUG-10 corregido] formato de "%s"', (input, expected) => {
    // Arrange: entrada de la tabla
    // Act
    const result = service.richText(input);
    // Assert
    expect(result).toEqual(expected);
  });

  it.each([
    [20, '20 s'],
    [90, '1 min 30 s'],
    [600, '10 min'],
    [3600, '1 h'],
    [5400, '1 h 30 min'],
  ])('[BUG-10 corregido] %s segundos se muestran como "%s"', (seconds, expected) => {
    // Arrange: segundos de la tabla
    // Act
    const result = service.formatDuration(seconds);
    // Assert
    expect(result).toBe(expected);
  });

  it.each([
    ['uno<br/>dos', 'uno\ndos'],
    ['<b>negrita</b> &amp; &lt;3', 'negrita & <3'],
    ['', ''],
  ])('stripHtml(%j)', (input, expected) => {
    // Arrange: entrada de la tabla
    // Act
    const result = service.stripHtml(input);
    // Assert
    expect(result).toBe(expected);
  });
});

describe('PdfService - portada (BUG-09 corregido)', () => {
  let service: any;

  beforeEach(() => {
    service = new PdfService();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it.each([
    ['PNG', PNG_1X1],
    ['WEBP', WEBP_1X1],
  ])('convierte %s a JPG', async (_format, base64) => {
    // Arrange
    const recipe = withPhoto(base64);
    // Act
    const cover = await service.coverImage(recipe);
    // Assert
    expect((await sizeOf(cover)).format).toBe('jpeg');
  });

  it('reduce las fotos grandes', async () => {
    // Arrange
    const big = (await image(4000, 3000).png().toBuffer()).toString('base64');
    // Act
    const cover = await service.coverImage(withPhoto(big));
    // Assert
    expect(await sizeOf(cover)).toEqual({ format: 'jpeg', width: 800, height: 600 });
  });

  it('respeta la orientación de la cámara', async () => {
    // Arrange: foto apaisada marcada para mostrarse girada
    const rotated = (await image(40, 20).withMetadata({ orientation: 6 }).jpeg().toBuffer()).toString('base64');
    // Act
    const cover = await service.coverImage(withPhoto(rotated));
    // Assert
    expect(await sizeOf(cover)).toMatchObject({ width: 20, height: 40 });
  });

  it.each([
    ['no hay fotos', aRecipe({ photos: [] })],
    ['el archivo no es una imagen', withPhoto(Buffer.from('esto no es una imagen').toString('base64'))],
  ])('queda sin portada si %s', async (_caso, recipe) => {
    // Arrange: receta de la tabla
    // Act
    const cover = await service.coverImage(recipe);
    // Assert
    expect(cover).toBeNull();
  });
});
