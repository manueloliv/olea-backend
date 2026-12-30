import { CreateAllergenDto, UpdateAllergenDto } from '../../../src/modules/allergens/dto/allergen.dto';
import { CreateCategoryDto, UpdateCategoryDto } from '../../../src/modules/categories/dto/category.dto';
import { CreateIngredientDto, UpdateIngredientDto } from '../../../src/modules/ingredients/dto/ingredient.dto';
import { ConvertMeasureDto, CreateMeasureDto, UpdateMeasureDto } from '../../../src/modules/measures/dto/measure.dto';
import { IDS } from '../../support/builders';
import { validate } from '../../support/validate';

describe.each([
  ['Category', CreateCategoryDto, UpdateCategoryDto, { name: 'Sopas' }, [['name', 'a'], ['name', 'a'.repeat(61)], ['description', 'a'.repeat(301)]]],
  ['Ingredient', CreateIngredientDto, UpdateIngredientDto, { name: 'Harina' }, [['name', 'a'], ['name', 'a'.repeat(81)]]],
  ['Allergen', CreateAllergenDto, UpdateAllergenDto, { name: 'Gluten', emoji: '🌾' }, [['name', 'a'], ['emoji', ''], ['emoji', 'a'.repeat(9)]]],
  ['Measure', CreateMeasureDto, UpdateMeasureDto, { name: 'Gramo', abbreviation: 'g', unitType: 'weight', baseFactor: 1 },
    [['name', 'a'], ['abbreviation', ''], ['abbreviation', 'a'.repeat(11)], ['unitType', 'otro'], ['baseFactor', 0], ['baseFactor', -1], ['baseFactor', 1_000_001]]],
] as [string, any, any, any, [string, unknown][]][])('DTOs de %s', (_name, Create, Update, valid, invalid) => {
  it('Create acepta datos válidos', async () => {
    // Arrange
    const payload = { ...valid };
    // Act
    const result = await validate(Create, payload);
    // Assert
    expect(result.errors).toBe('');
  });

  it('Create rechaza body vacío y Update lo acepta', async () => {
    // Arrange
    const payload = {};
    // Act
    const [created, updated] = [await validate(Create, payload), await validate(Update, payload)];
    // Assert
    expect([created.ok, updated.ok]).toEqual([false, true]);
  });

  it.each(invalid)('rechaza %s inválido (%#)', async (field, value) => {
    // Arrange
    const payload = { ...valid, [field]: value };
    // Act
    const [created, updated] = [await validate(Create, payload), await validate(Update, payload)];
    // Assert
    expect(created.errors).toContain(field);
    expect(updated.errors).toContain(field);
  });
});

describe('ConvertMeasureDto', () => {
  const valid = { quantity: '2', fromMeasureId: IDS.measure, toMeasureId: IDS.missing };

  it('convierte quantity a número', async () => {
    // Arrange
    const payload = { ...valid };
    // Act
    const result = await validate(ConvertMeasureDto, payload, 'query');
    // Assert
    expect(result.value.quantity).toBe(2);
  });

  it.each([
    ['quantity', '0'], ['quantity', '-1'], ['quantity', 'abc'], ['quantity', '1000001'],
    ['fromMeasureId', 'x'], ['toMeasureId', 'x'],
  ])('rechaza %s=%s', async (field, value) => {
    // Arrange
    const payload = { ...valid, [field]: value };
    // Act
    const result = await validate(ConvertMeasureDto, payload, 'query');
    // Assert
    expect(result.errors).toContain(field);
  });
});
