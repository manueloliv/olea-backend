import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PreparationStep } from '../../src/modules/recipes/entities/preparation-step.entity';
import { RecipeIngredient } from '../../src/modules/recipes/entities/recipe-ingredient.entity';
import { RecipePhoto } from '../../src/modules/recipes/entities/recipe-photo.entity';
import { Recipe } from '../../src/modules/recipes/entities/recipe.entity';
import { RecipesService } from '../../src/modules/recipes/recipes.service';
import { aPhoto, aRecipeDto, aStepInput, anIngredientInput, IDS } from '../support/builders';
import { newDataSource, resetDatabase, Seed, seedBase } from '../support/db';

describe('RecipesService + PostgreSQL', () => {
  let ds: DataSource;
  let service: RecipesService;
  let seed: Seed;
  let ana: { userId: string; role: string };
  let beto: { userId: string; role: string };

  const dto = (o: any = {}) =>
    aRecipeDto({ categoryId: seed.bread.id, ingredients: [anIngredientInput({ measureId: seed.gram.id })], ...o });
  const create = (o: any = {}) => service.create(ana.userId, dto(o));
  const read = (id: string) => service.findOwnedOrFail(id, ana);

  beforeAll(async () => {
    await resetDatabase();
    ds = await newDataSource().initialize();
    service = new RecipesService(
      ds.getRepository(Recipe),
      ds.getRepository(RecipePhoto),
      ds.getRepository(RecipeIngredient),
      ds.getRepository(PreparationStep),
    );
  });

  beforeEach(async () => {
    await ds.query('TRUNCATE users, categories, measures, ingredients, allergens CASCADE');
    seed = await seedBase(ds);
    ana = { userId: seed.ana.id, role: 'user' };
    beto = { userId: seed.beto.id, role: 'user' };
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('guarda y lee la receta con fotos, ingredientes, alérgenos y pasos', async () => {
    // Arrange
    const override = {
      photos: [aPhoto()],
      ingredients: [anIngredientInput({ measureId: seed.gram.id, allergenIds: [seed.gluten.id] })],
    };
    // Act
    const saved = await create(override);
    const found = await read(saved.id);
    // Assert
    expect(found.photos).toHaveLength(1);
    expect(found.ingredients[0].allergens[0].name).toBe('Gluten');
    expect(found.ingredients[0].measure.abbreviation).toBe('g');
    expect(found.steps[0].content).toBe('Mezclar todo');
  });

  it('aísla las recetas entre usuarios', async () => {
    // Arrange
    const { id } = await create();
    // Act
    const list = await service.findMine(beto.userId);
    // Assert
    expect(list).toEqual([]);
    await expect(service.findOwnedOrFail(id, beto)).rejects.toThrow(ForbiddenException);
  });

  it('deshabilitar la oculta del listado y habilitar la recupera', async () => {
    // Arrange
    const { id } = await create();
    // Act
    await service.setEnabled(id, ana, false);
    const hidden = await service.findMine(ana.userId);
    await service.setEnabled(id, ana, true);
    const restored = await service.findMine(ana.userId);
    // Assert
    expect(hidden).toHaveLength(0);
    expect(restored).toHaveLength(1);
  });

  it('reordena los pasos', async () => {
    // Arrange
    const { id } = await create({ steps: [aStepInput({ content: 'A', order: 0 }), aStepInput({ content: 'B', order: 1 })] });
    const before = await read(id);
    // Act
    await service.reorderSteps(id, ana, { orderedStepIds: before.steps.map((s) => s.id).reverse() });
    // Assert
    expect((await read(id)).steps.map((s) => s.content)).toEqual(['B', 'A']);
  });

  it('busca sin distinguir mayúsculas y trata % como texto', async () => {
    // Arrange
    await create({ name: '100% cacao' });
    await create({ name: 'Pan de campo' });
    // Act
    const byName = await service.search(ana.userId, { query: 'PAN' });
    const byPercent = await service.search(ana.userId, { query: '%' });
    // Assert
    expect(byName.map((r) => r.name)).toEqual(['Pan de campo']);
    expect(byPercent.map((r) => r.name)).toEqual(['100% cacao']);
  });

  it('el enlace compartido permite leer y deja de servir si la receta se deshabilita', async () => {
    // Arrange
    const { id } = await create();
    const { shareToken } = await service.createShareLink(id, ana);
    // Act
    const shared = await service.findByShareToken(shareToken);
    await service.setEnabled(id, ana, false);
    // Assert
    expect(shared.id).toBe(id);
    await expect(service.findByShareToken(shareToken)).rejects.toThrow(NotFoundException);
  });

  const two = () => [
    anIngredientInput({ freeTextName: 'Harina', measureId: seed.gram.id }),
    anIngredientInput({ freeTextName: 'Agua', measureId: seed.gram.id }),
  ];
  const usingSecond = [aStepInput({ referencedIngredientIndexes: [1] })];
  const referenced = async (id: string) => (await read(id)).steps[0].referencedIngredients.map((i) => i.freeTextName);

  it('revocar el enlace lo deja sin efecto', async () => {
    // Arrange
    const { id } = await create();
    const { shareToken } = await service.createShareLink(id, ana);
    // Act
    await service.revokeShareLink(id, ana);
    // Assert
    await expect(service.findByShareToken(shareToken)).rejects.toThrow(NotFoundException);
  });

  it('un update fallido no cambia nada', async () => {
    // Arrange
    const { id } = await create({ photos: [aPhoto()] });
    // Act
    const act = service.update(id, ana, {
      name: 'Otro', photos: [], ingredients: [anIngredientInput({ measureId: IDS.missing })], steps: [],
    });
    // Assert
    await expect(act).rejects.toBeDefined();
    const found = await read(id);
    expect([found.name, found.photos.length, found.ingredients.length, found.steps.length]).toEqual(['Pan casero', 1, 1, 1]);
  });

  it('un create fallido no deja una receta a medias', async () => {
    // Arrange
    const override = { ingredients: [anIngredientInput({ measureId: IDS.missing })] };
    // Act
    const act = create(override);
    // Assert
    await expect(act).rejects.toBeDefined();
    expect(await service.findMine(ana.userId)).toEqual([]);
  });

  it('crea la receta con pasos que referencian ingredientes', async () => {
    // Arrange
    const override = { ingredients: two(), steps: usingSecond };
    // Act
    const { id } = await create(override);
    // Assert
    expect(await referenced(id)).toEqual(['Agua']);
  });

  it('al reemplazar ingredientes y pasos, las referencias siguen la nueva lista', async () => {
    // Arrange
    const { id } = await create({ ingredients: two(), steps: usingSecond });
    // Act
    await service.update(id, ana, { ingredients: two().reverse(), steps: usingSecond });
    // Assert
    expect(await referenced(id)).toEqual(['Harina']);
  });

  it('con solo pasos, referencia los ingredientes que ya había', async () => {
    // Arrange
    const { id } = await create({ ingredients: two() });
    // Act
    await service.update(id, ana, { steps: usingSecond });
    // Assert
    expect(await referenced(id)).toEqual(['Agua']);
  });

  it('no deja cambiar ingredientes referenciados sin enviar los pasos', async () => {
    // Arrange
    const { id } = await create({ ingredients: two(), steps: usingSecond });
    // Act
    const act = service.update(id, ana, { ingredients: two() });
    // Assert
    await expect(act).rejects.toThrow(BadRequestException);
    expect(await referenced(id)).toEqual(['Agua']);
  });

  it('ignora ids de ingredientes de otro usuario', async () => {
    // Arrange
    const foreign = await service.create(beto.userId, dto());
    const foreignId = (await service.findOwnedOrFail(foreign.id, beto)).ingredients[0].id;
    // Act
    const { id } = await create({ steps: [aStepInput({ referencedRecipeIngredientIds: [foreignId] })] });
    // Assert
    expect(await referenced(id)).toEqual([]);
  });

  it('cambia la categoría', async () => {
    // Arrange
    const { id } = await create();
    // Act
    await service.update(id, ana, { categoryId: seed.dessert.id });
    // Assert
    const found = await read(id);
    expect([found.categoryId, found.category.name]).toEqual([seed.dessert.id, 'Postres']);
  });

  it('null borra un campo opcional y no enviarlo lo conserva', async () => {
    // Arrange
    const { id } = await create({ videoUrl: 'https://youtu.be/abc', prepTimeMinutes: 10 });
    // Act
    await service.update(id, ana, { videoUrl: null as any });
    // Assert
    const found = await read(id);
    expect([found.videoUrl, found.prepTimeMinutes]).toEqual([null, 10]);
  });

  it('devuelve las cantidades como número', async () => {
    // Arrange
    const { id } = await create();
    // Act
    const found = await read(id);
    // Assert
    expect(found.ingredients[0].quantity).toBe(200);
  });

  it('buscar por ingrediente devuelve la receta con todos sus ingredientes', async () => {
    // Arrange
    await create({ ingredients: two() });
    await create({ name: 'Sin harina', ingredients: [anIngredientInput({ freeTextName: 'Arroz', measureId: seed.gram.id })] });
    // Act
    const results = await service.search(ana.userId, { ingredient: 'harina' });
    // Assert
    expect(results.map((r) => [r.name, r.ingredients.length])).toEqual([['Pan casero', 2]]);
  });

  it('las deshabilitadas salen en su lista y vuelven al restaurarlas', async () => {
    // Arrange
    const { id } = await create();
    await create({ name: 'Activa' });
    await service.setEnabled(id, ana, false);
    // Act
    const disabled = await service.findDisabled(ana.userId);
    const others = await service.findDisabled(beto.userId);
    await service.setEnabled(id, ana, true);
    // Assert
    expect(disabled.map((r) => r.id)).toEqual([id]);
    expect(others).toEqual([]);
    expect(await service.findDisabled(ana.userId)).toEqual([]);
    expect(await service.findMine(ana.userId)).toHaveLength(2);
  });

  it('los listados traen solo la portada y el detalle todas las fotos', async () => {
    // Arrange
    const photos = [aPhoto({ order: 2, extension: 'jpg' }), aPhoto({ order: 0 }), aPhoto({ order: 1 })];
    const { id } = await create({ photos });
    await create({ name: 'Sin fotos' });
    // Act
    const list = await service.findMine(ana.userId);
    const found = await service.search(ana.userId, { query: 'Pan' });
    // Assert
    expect(list.map((r) => r.photos.map((p) => p.order))).toEqual([[], [0]]);
    expect(found[0].photos).toHaveLength(1);
    expect(list[1].category.name).toBe('Panadería');
    expect((await read(id)).photos).toHaveLength(3);
  });

  it('pagina por recetas, sin repetir ni saltar, aunque tengan varios ingredientes', async () => {
    // Arrange
    for (const name of ['Uno', 'Dos', 'Tres']) await create({ name, ingredients: two() });
    // Act
    const first = await service.search(ana.userId, { ingredient: 'a', limit: 2 });
    const second = await service.search(ana.userId, { ingredient: 'a', limit: 2, page: 2 });
    // Assert
    expect([...first, ...second].map((r) => r.name)).toEqual(['Tres', 'Dos', 'Uno']);
    expect(first[0].ingredients).toHaveLength(2);
    expect(await service.findMine(ana.userId, { page: 3, limit: 2 })).toEqual([]);
  });
});
