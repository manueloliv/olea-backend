import { CreateRecipeDto, PaginationDto, ReorderStepsDto, ScaleRecipeDto, SearchRecipeDto, UpdateRecipeDto } from '../../../src/modules/recipes/dto/recipe.dto';
import { aPhoto, aRecipeDto, aStepInput, anIngredientInput, IDS } from '../../support/builders';
import { validate } from '../../support/validate';

describe('CreateRecipeDto', () => {
  it('acepta una receta completa', async () => {
    // Arrange
    const payload = aRecipeDto({
      description: 'Rica', servings: 4, prepTimeMinutes: 0, cookTimeMinutes: 1440,
      videoUrl: 'https://youtu.be/abc', photos: [aPhoto({ order: 0 })],
      ingredients: [anIngredientInput({ ingredientId: IDS.ingredient, allergenIds: [IDS.missing] })],
      steps: [aStepInput({ timerSeconds: 86_400, referencedIngredientIndexes: [0] })],
    });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toBe('');
  });

  it.each(['name', 'categoryId', 'ingredients', 'steps'])('exige %s', async (field) => {
    // Arrange
    const payload: any = aRecipeDto();
    delete payload[field];
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });

  it.each([
    ['name', 'a'], ['name', '    '], ['name', 'a'.repeat(121)],
    ['description', 'a'.repeat(2001)],
    ['categoryId', 'no-uuid'],
    ['servings', 0], ['servings', 101], ['servings', 1.5],
    ['prepTimeMinutes', -1], ['prepTimeMinutes', 1441],
    ['cookTimeMinutes', -1], ['cookTimeMinutes', 'abc'],
    ['videoUrl', 'youtube.com/x'], ['videoUrl', 'javascript:alert(1)'], ['videoUrl', 'ftp://x.com/v'], ['videoUrl', ''],
    ['videoUrl', `https://x.com/${'a'.repeat(500)}`],
    ['photos', Array(6).fill(aPhoto())], ['photos', 'no-es-lista'],
    ['ingredients', Array(101).fill(anIngredientInput())],
    ['steps', Array(101).fill(aStepInput())],
  ])('rechaza %s inválido (%#)', async (field, value) => {
    // Arrange
    const payload = aRecipeDto({ [field]: value });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });

  it.each([
    ['ingredientId', 'x'], ['freeTextName', ''], ['freeTextName', 'a'.repeat(101)],
    ['quantity', 0], ['quantity', -1], ['quantity', 100_001], ['quantity', 'mucho'],
    ['measureId', 'x'], ['allergenIds', ['x']], ['allergenIds', Array(21).fill(IDS.missing)],
    ['order', -1], ['order', 201],
  ])('ingrediente: rechaza %s (%#)', async (field, value) => {
    // Arrange
    const payload = aRecipeDto({ ingredients: [anIngredientInput({ [field]: value })] });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });

  it.each([
    ['content', ''], ['content', 'a'.repeat(4001)],
    ['timerSeconds', 0], ['timerSeconds', 86_401],
    ['order', -1], ['order', 201], ['order', undefined],
    ['referencedIngredientIndexes', [-1]], ['referencedIngredientIndexes', [1.5]], ['referencedIngredientIndexes', [100]],
    ['referencedIngredientIndexes', [0, 0]], ['referencedIngredientIndexes', 'x'],
    ['referencedRecipeIngredientIds', ['x']], ['referencedRecipeIngredientIds', Array(51).fill(IDS.missing)],
  ])('paso: rechaza %s (%#)', async (field, value) => {
    // Arrange
    const payload = aRecipeDto({ steps: [aStepInput({ [field]: value })] });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });

  it.each([
    ['base64Data', 'corto'], ['base64Data', 'a'.repeat(7_000_001)],
    ['extension', 'gif'], ['extension', 'PNG'],
    ['sizeBytes', 0], ['sizeBytes', 5 * 1024 * 1024 + 1],
    ['order', -1], ['order', 5],
  ])('foto: rechaza %s (%#)', async (field, value) => {
    // Arrange
    const payload = aRecipeDto({ photos: [aPhoto({ [field]: value })] });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });

  it('recorta y escapa < > en los textos libres', async () => {
    // Arrange
    const payload = aRecipeDto({ name: '  <b>Pan</b>  ', steps: [aStepInput({ content: '<script>' })] });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    expect(result.value.name).toBe('&lt;b&gt;Pan&lt;/b&gt;');
    expect(result.value.steps[0].content).toBe('&lt;script&gt;');
  });

  it('rechaza campos de sistema (ownerId, isFavorite, shareToken)', async () => {
    // Arrange
    const payload = aRecipeDto({ ownerId: IDS.other, isFavorite: true, shareToken: 'x' });
    // Act
    const result = await validate(CreateRecipeDto, payload);
    // Assert
    for (const field of ['ownerId', 'isFavorite', 'shareToken']) {
      expect(result.errors).toContain(`property ${field} should not exist`);
    }
  });
});

describe('UpdateRecipeDto', () => {
  it('acepta un body vacío (todo opcional)', async () => {
    // Arrange
    const payload = {};
    // Act
    const result = await validate(UpdateRecipeDto, payload);
    // Assert
    expect(result.ok).toBe(true);
  });

  it.each([
    ['name', 'a'], ['categoryId', 'x'], ['servings', 0], ['prepTimeMinutes', 1441],
    ['cookTimeMinutes', -1], ['videoUrl', 'x'], ['description', 'a'.repeat(2001)],
  ])('rechaza %s inválido', async (field, value) => {
    // Arrange
    const payload = { [field]: value };
    // Act
    const result = await validate(UpdateRecipeDto, payload);
    // Assert
    expect(result.errors).toContain(field);
  });
});

describe('ReorderStepsDto', () => {
  it.each([
    [[IDS.step, IDS.missing], true],
    [['x'], false],
    ['no-lista', false],
    [Array(101).fill(IDS.step), false],
    [undefined, false],
  ])('orderedStepIds (%#) válido: %s', async (orderedStepIds, ok) => {
    // Arrange
    const payload = { orderedStepIds };
    // Act
    const result = await validate(ReorderStepsDto, payload);
    // Assert
    expect(result.ok).toBe(ok);
  });
});

describe('SearchRecipeDto', () => {
  it('convierte los parámetros de la URL a su tipo', async () => {
    // Arrange
    const payload = { query: '  pan ', maxPrepTimeMinutes: '30', favoritesOnly: 'true' };
    // Act
    const result = await validate(SearchRecipeDto, payload, 'query');
    // Assert
    expect(result.value).toMatchObject({ query: 'pan', maxPrepTimeMinutes: 30, favoritesOnly: true });
  });

  it.each([
    ['query', 'a'.repeat(121)], ['ingredient', 'a'.repeat(101)], ['categoryId', 'x'],
    ['maxPrepTimeMinutes', '-1'], ['maxPrepTimeMinutes', '1441'], ['maxPrepTimeMinutes', 'abc'],
  ])('rechaza %s (%#)', async (field, value) => {
    // Arrange
    const payload = { [field]: value };
    // Act
    const result = await validate(SearchRecipeDto, payload, 'query');
    // Assert
    expect(result.errors).toContain(field);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('[BUG-14 corregido] favoritesOnly=%s se lee como %s', async (value, expected) => {
    // Arrange
    const payload = { favoritesOnly: value };
    // Act
    const result = await validate(SearchRecipeDto, payload, 'query');
    // Assert
    expect(result.value.favoritesOnly).toBe(expected);
  });

  it('rechaza un favoritesOnly que no es booleano', async () => {
    // Arrange
    const payload = { favoritesOnly: 'quizas' };
    // Act
    const result = await validate(SearchRecipeDto, payload, 'query');
    // Assert
    expect(result.errors).toContain('favoritesOnly');
  });
});

describe('ScaleRecipeDto', () => {
  it('convierte servings a número', async () => {
    // Arrange
    const payload = { servings: '6' };
    // Act
    const result = await validate(ScaleRecipeDto, payload, 'query');
    // Assert
    expect(result.value.servings).toBe(6);
  });

  it.each([undefined, '', 'abc', '0', '1.5', '101'])('[BUG-13 corregido] rechaza servings=%s', async (servings) => {
    // Arrange
    const payload = { servings };
    // Act
    const result = await validate(ScaleRecipeDto, payload, 'query');
    // Assert
    expect(result.errors).toContain('servings');
  });
});

describe.each([
  ['PaginationDto', PaginationDto],
  ['SearchRecipeDto', SearchRecipeDto],
] as [string, any][])('Paginación en %s', (_name, Dto) => {
  it.each([{}, { page: '1' }, { limit: '100' }, { page: '3', limit: '20' }])('acepta %j', async (payload) => {
    // Arrange: parámetros de la tabla
    // Act
    const result = await validate(Dto, payload, 'query');
    // Assert
    expect(result.errors).toBe('');
  });

  it.each([
    ['page', '0'], ['page', '1.5'], ['page', '10001'], ['page', 'abc'],
    ['limit', '0'], ['limit', '101'], ['limit', '-1'], ['limit', ''],
  ])('rechaza %s=%s', async (field, value) => {
    // Arrange
    const payload = { [field]: value };
    // Act
    const result = await validate(Dto, payload, 'query');
    // Assert
    expect(result.errors).toContain(field);
  });
});
