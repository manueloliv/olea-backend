import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AllergensController, AllergensService } from '../../../src/modules/allergens/allergens.module';
import { CategoriesController, CategoriesService } from '../../../src/modules/categories/categories.module';
import { IngredientsController, IngredientsService } from '../../../src/modules/ingredients/ingredients.module';
import { MeasuresController, MeasuresService } from '../../../src/modules/measures/measures.module';
import { IDS } from '../../support/builders';
import { mockRepository } from '../../support/mocks';

describe.each([
  ['Categories', CategoriesService, CategoriesController],
  ['Ingredients', IngredientsService, IngredientsController],
  ['Allergens', AllergensService, AllergensController],
  ['Measures', MeasuresService, MeasuresController],
] as [string, any, any][])('Catálogo %s', (_name, Service, Controller) => {
  let repo: ReturnType<typeof mockRepository>;
  let service: any;
  let controller: any;

  beforeEach(() => {
    repo = mockRepository();
    service = new Service(repo);
    controller = new Controller(service);
  });

  it('el listado público pide solo habilitados', async () => {
    // Arrange
    repo.find.mockResolvedValue([]);
    // Act
    await controller.findAllEnabled();
    // Assert
    expect(repo.find).toHaveBeenCalledWith({ where: { isEnabled: true } });
  });

  it('el listado de admin pide todos', async () => {
    // Arrange
    repo.find.mockResolvedValue([]);
    // Act
    await controller.findAll();
    // Assert
    expect(repo.find).toHaveBeenCalledWith();
  });

  it('crea un registro', async () => {
    // Arrange
    const dto = { name: 'Nuevo' };
    // Act
    const result = await controller.create(dto);
    // Assert
    expect(result).toEqual(dto);
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('actualiza un registro existente', async () => {
    // Arrange
    repo.findOne.mockResolvedValue({ id: IDS.missing, name: 'Viejo' });
    // Act
    const result = await controller.update(IDS.missing, { name: 'Nuevo' });
    // Assert
    expect(result.name).toBe('Nuevo');
  });

  it.each([
    ['enable', true],
    ['disable', false],
  ])('%s cambia isEnabled sin borrar', async (method, expected) => {
    // Arrange
    repo.findOne.mockResolvedValue({ id: IDS.missing, isEnabled: !expected });
    // Act
    const result = await controller[method](IDS.missing);
    // Assert
    expect(result.isEnabled).toBe(expected);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it.each(['update', 'enable', 'disable'])('%s: 404 si no existe', async (method) => {
    // Arrange
    repo.findOne.mockResolvedValue(null);
    // Act
    const act = controller[method](IDS.missing, {});
    // Assert
    await expect(act).rejects.toThrow(NotFoundException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('propaga un fallo al guardar', async () => {
    // Arrange
    repo.save.mockRejectedValue(new Error('duplicado'));
    // Act
    const act = controller.create({ name: 'x' });
    // Assert
    await expect(act).rejects.toThrow('duplicado');
  });
});

describe('Conversión de medidas', () => {
  const measure = (id: string, unitType: string, baseFactor: string) => ({ id, name: id, unitType, baseFactor });
  const catalog: Record<string, any> = {
    g: measure('g', 'weight', '1.0000'),
    kg: measure('kg', 'weight', '1000.0000'),
    oz: measure('oz', 'weight', '28.3495'),
    ml: measure('ml', 'volume', '1.0000'),
    taza: measure('taza', 'volume', '240.0000'),
    pizca: measure('pizca', 'unit', '1.0000'),
    u: measure('u', 'unit', '1.0000'),
  };
  let controller: MeasuresController;

  beforeEach(() => {
    const repo = mockRepository();
    repo.findOne.mockImplementation(async ({ where }: any) => catalog[where.id] ?? null);
    controller = new MeasuresController(new MeasuresService(repo as any));
  });

  it.each([
    [2, 'kg', 'g', 2000],
    [1, 'oz', 'g', 28.3495],
    [100, 'g', 'oz', 3.5274],
    [480, 'ml', 'taza', 2],
  ])('%s %s = %s', async (quantity, fromMeasureId, toMeasureId, expected) => {
    // Arrange
    const dto = { quantity, fromMeasureId, toMeasureId };
    // Act
    const result = await controller.convert(dto);
    // Assert
    expect(result).toEqual({ quantity: expected, measureId: toMeasureId });
  });

  it('rechaza convertir peso a volumen', async () => {
    // Arrange
    const dto = { quantity: 1, fromMeasureId: 'g', toMeasureId: 'ml' };
    // Act
    const act = controller.convert(dto);
    // Assert
    await expect(act).rejects.toThrow(BadRequestException);
  });

  it.each([
    ['origen', 'x', 'g'],
    ['destino', 'g', 'x'],
  ])('404 si no existe la medida de %s', async (_caso, fromMeasureId, toMeasureId) => {
    // Arrange
    const dto = { quantity: 1, fromMeasureId, toMeasureId };
    // Act
    const act = controller.convert(dto);
    // Assert
    await expect(act).rejects.toThrow(NotFoundException);
  });

  it.each([
    ['pizca', 'u'],
    ['u', 'pizca'],
  ])('[BUG-18 corregido] rechaza convertir %s a %s', async (fromMeasureId, toMeasureId) => {
    // Arrange
    const dto = { quantity: 3, fromMeasureId, toMeasureId };
    // Act
    const act = controller.convert(dto);
    // Assert
    await expect(act).rejects.toThrow(BadRequestException);
  });

  it('convertir una medida a sí misma conserva la cantidad', async () => {
    // Arrange
    const dto = { quantity: 3, fromMeasureId: 'pizca', toMeasureId: 'pizca' };
    // Act
    const result = await controller.convert(dto);
    // Assert
    expect(result.quantity).toBe(3);
  });
});
