import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PreparationStep } from '../../../src/modules/recipes/entities/preparation-step.entity';
import { RecipeIngredient } from '../../../src/modules/recipes/entities/recipe-ingredient.entity';
import { RecipePhoto } from '../../../src/modules/recipes/entities/recipe-photo.entity';
import { Recipe } from '../../../src/modules/recipes/entities/recipe.entity';
import { RecipesService } from '../../../src/modules/recipes/recipes.service';
import { admin, aPhoto, aRecipe, aRecipeDto, aStepInput, anIngredientInput, IDS, owner, stranger } from '../../support/builders';
import { mockQueryBuilder, mockRepository } from '../../support/mocks';

const photoOfBytes = (bytes: number, o: any = {}) =>
  aPhoto({ base64Data: Buffer.alloc(bytes).toString('base64'), ...o });
const THREE_MB = 3 * 1024 * 1024;

describe('RecipesService', () => {
  let recipes: any;
  let steps: ReturnType<typeof mockRepository>;
  // Repositorios "de la transacción": distintos de los normales para comprobar dónde se escribe.
  let tx: Record<'recipes' | 'photos' | 'ingredients' | 'steps', ReturnType<typeof mockRepository>>;
  let transaction: jest.Mock;
  let service: RecipesService;

  beforeEach(() => {
    recipes = mockRepository();
    steps = mockRepository();
    tx = { recipes: mockRepository(), photos: mockRepository(), ingredients: mockRepository(), steps: mockRepository() };
    tx.recipes.save.mockImplementation(async (r: any) => ({ ...r, id: IDS.recipe }));
    tx.ingredients.save.mockImplementation(async (rows: any) => rows.map((r: any, i: number) => ({ ...r, id: `nuevo-${i}` })));
    const byEntity = new Map<unknown, unknown>([
      [Recipe, tx.recipes], [RecipePhoto, tx.photos], [RecipeIngredient, tx.ingredients], [PreparationStep, tx.steps],
    ]);
    transaction = jest.fn(async (work: any) => work({ getRepository: (entity: unknown) => byEntity.get(entity) }));
    recipes.manager = { transaction };
    recipes.findOne.mockResolvedValue(aRecipe());
    service = new RecipesService(recipes, mockRepository() as any, mockRepository() as any, steps as any);
  });

  const savedIn = (repo: keyof typeof tx) => tx[repo].save.mock.calls[0][0];

  describe('create', () => {
    it('guarda todo dentro de una transacción, con porciones y orden por defecto', async () => {
      // Arrange
      const dto = aRecipeDto({
        photos: [aPhoto(), aPhoto()],
        ingredients: [anIngredientInput(), anIngredientInput({ freeTextName: 'Sal', allergenIds: [IDS.missing] })],
      });
      // Act
      await service.create(IDS.owner, dto);
      // Assert
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(savedIn('recipes')).toMatchObject({ ownerId: IDS.owner, servings: 4 });
      expect(savedIn('photos').map((p: any) => p.order)).toEqual([0, 1]);
      expect(savedIn('ingredients').map((i: any) => i.order)).toEqual([0, 1]);
      expect(savedIn('ingredients')[1].allergens).toEqual([{ id: IDS.missing }]);
      expect(recipes.save).not.toHaveBeenCalled();
    });

    it('respeta el orden y las porciones enviados', async () => {
      // Arrange
      const dto = aRecipeDto({ servings: 8, photos: [aPhoto({ order: 3 })], ingredients: [anIngredientInput({ order: 7 })] });
      // Act
      await service.create(IDS.owner, dto);
      // Assert
      expect([savedIn('recipes').servings, savedIn('photos')[0].order, savedIn('ingredients')[0].order]).toEqual([8, 3, 7]);
    });

    it('[BUG-04 corregido] enlaza cada paso con el ingrediente de la posición indicada', async () => {
      // Arrange
      const dto = aRecipeDto({
        ingredients: [anIngredientInput(), anIngredientInput({ freeTextName: 'Agua' })],
        steps: [aStepInput({ referencedIngredientIndexes: [1], referencedRecipeIngredientIds: [IDS.ingredient] })],
      });
      // Act
      await service.create(IDS.owner, dto);
      // Assert: solo cuentan las posiciones; los ids antiguos se ignoran
      expect(savedIn('steps')[0].referencedIngredients).toEqual([{ id: 'nuevo-1' }]);
    });

    it.each([
      ['más de 5 fotos', { photos: Array(6).fill(aPhoto()) }, 'Máximo 5 fotos'],
      ['extensión no permitida', { photos: [aPhoto({ extension: 'gif' })] }, 'Extensión de imagen no permitida'],
      ['foto demasiado pesada', { photos: [photoOfBytes(THREE_MB + 1)] }, 'supera el peso'],
      ['[BUG-15 corregido] peso real mayor que el declarado', { photos: [photoOfBytes(4 * 1024 * 1024, { sizeBytes: 100 })] }, 'supera el peso'],
      ['foto que no es base64', { photos: [aPhoto({ base64Data: 'data:image/png;base64,abc' })] }, 'base64 válido'],
      ['ingrediente sin catálogo ni nombre', { ingredients: [anIngredientInput({ freeTextName: undefined })] }, 'Cada ingrediente'],
      ['referencia fuera de la lista', { steps: [aStepInput({ referencedIngredientIndexes: [1] })] }, 'no está en la lista'],
    ])('rechaza %s', async (_caso, override, message) => {
      // Arrange
      const dto = aRecipeDto(override);
      // Act
      const act = service.create(IDS.owner, dto);
      // Assert
      await expect(act).rejects.toThrow(message);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('acepta la extensión en mayúsculas y con punto, y el peso exacto del límite', async () => {
      // Arrange
      const dto = aRecipeDto({ photos: [photoOfBytes(THREE_MB, { extension: '.PNG' })] });
      // Act
      await service.create(IDS.owner, dto);
      // Assert
      expect(savedIn('photos')).toHaveLength(1);
    });

    it('propaga un fallo al guardar', async () => {
      // Arrange
      tx.steps.save.mockRejectedValue(new Error('db caída'));
      // Act
      const act = service.create(IDS.owner, aRecipeDto());
      // Assert
      await expect(act).rejects.toThrow('db caída');
    });

    it('guarda el peso medido y el base64 sin saltos de línea', async () => {
      // Arrange
      const base64Data = Buffer.alloc(100).toString('base64');
      const dto = aRecipeDto({ photos: [aPhoto({ base64Data: `${base64Data.slice(0, 76)}\r\n${base64Data.slice(76)}`, sizeBytes: 1 })] });
      // Act
      await service.create(IDS.owner, dto);
      // Assert
      expect(savedIn('photos')[0]).toMatchObject({ base64Data, sizeBytes: 100 });
    });

    it('[BUG-15 corregido] aplica el límite configurado en el momento de usarlo', async () => {
      // Arrange
      process.env.MAX_PHOTOS_PER_RECIPE = '1';
      // Act
      const act = service.create(IDS.owner, aRecipeDto({ photos: [aPhoto(), aPhoto()] }));
      // Assert
      await expect(act).rejects.toThrow('Máximo 1 fotos');
      process.env.MAX_PHOTOS_PER_RECIPE = '5';
    });
  });

  describe('permisos (findOwnedOrFail)', () => {
    it.each([
      ['el dueño', owner],
      ['el admin', admin],
    ])('permite a %s', async (_caso, requester) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      const result = await service.findOwnedOrFail(IDS.recipe, requester);
      // Assert
      expect(result.id).toBe(IDS.recipe);
    });

    const operations: [string, (s: RecipesService) => Promise<unknown>][] = [
      ['findOwnedOrFail', (s) => s.findOwnedOrFail(IDS.recipe, stranger)],
      ['update', (s) => s.update(IDS.recipe, stranger, {})],
      ['reorderSteps', (s) => s.reorderSteps(IDS.recipe, stranger, { orderedStepIds: [] })],
      ['toggleFavorite', (s) => s.toggleFavorite(IDS.recipe, stranger)],
      ['setEnabled', (s) => s.setEnabled(IDS.recipe, stranger, false)],
      ['scaleServings', (s) => s.scaleServings(IDS.recipe, stranger, 2)],
      ['createShareLink', (s) => s.createShareLink(IDS.recipe, stranger)],
      ['revokeShareLink', (s) => s.revokeShareLink(IDS.recipe, stranger)],
    ];

    it.each(operations)('%s: 403 para otro usuario', async (_name, operation) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      const act = operation(service);
      // Assert
      await expect(act).rejects.toThrow(ForbiddenException);
      expect(recipes.save).not.toHaveBeenCalled();
    });

    it.each(operations)('%s: 404 si la receta no existe', async (_name, operation) => {
      // Arrange
      recipes.findOne.mockResolvedValue(null);
      // Act
      const act = operation(service);
      // Assert
      await expect(act).rejects.toThrow(NotFoundException);
    });
  });

  describe('listado y búsqueda', () => {
    it.each([
      ['findMine', true],
      ['findDisabled', false],
    ])('%s filtra propias con isEnabled=%s y trae solo la portada', async (method, isEnabled) => {
      // Arrange
      const qb = mockQueryBuilder([aRecipe()]);
      recipes.createQueryBuilder.mockReturnValue(qb);
      // Act
      const result = await (service as any)[method](IDS.owner);
      // Assert
      expect(result).toHaveLength(1);
      expect(qb.where).toHaveBeenCalledWith('recipe.ownerId = :ownerId', { ownerId: IDS.owner });
      expect(qb.andWhere).toHaveBeenCalledWith('recipe.isEnabled = :isEnabled', { isEnabled });
      expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('recipe.photos', 'photo', expect.stringContaining('LIMIT 1'));
      expect(qb.orderBy).toHaveBeenCalledWith('recipe.createdAt', 'DESC');
    });

    it.each([
      [{ page: 2, limit: 10 }, 10, 10],
      [{ page: 3 }, 40, 20],
      [{ limit: 5 }, 0, 5],
    ])('pagina con %j', async (pagination, skip, take) => {
      // Arrange
      const qb = mockQueryBuilder();
      recipes.createQueryBuilder.mockReturnValue(qb);
      // Act
      await service.findMine(IDS.owner, pagination);
      await service.search(IDS.owner, pagination);
      // Assert
      for (const [method, value] of [[qb.skip, skip], [qb.take, take]] as const) {
        expect(method).toHaveBeenCalledTimes(2);
        expect(method).toHaveBeenCalledWith(value);
      }
    });

    it('sin page ni limit devuelve todo', async () => {
      // Arrange
      const qb = mockQueryBuilder();
      recipes.createQueryBuilder.mockReturnValue(qb);
      // Act
      await service.findMine(IDS.owner);
      // Assert
      expect(qb.skip).not.toHaveBeenCalled();
      expect(qb.take).not.toHaveBeenCalled();
    });

    it('sin filtros solo aplica dueño y habilitada', async () => {
      // Arrange
      const qb = mockQueryBuilder([aRecipe()]);
      recipes.createQueryBuilder.mockReturnValue(qb);
      // Act
      await service.search(IDS.owner, {});
      // Assert
      expect(qb.where).toHaveBeenCalledWith('recipe.ownerId = :ownerId', { ownerId: IDS.owner });
      expect(qb.andWhere).toHaveBeenCalledTimes(1);
    });

    it('aplica todos los filtros y escapa comodines', async () => {
      // Arrange
      const qb = mockQueryBuilder();
      recipes.createQueryBuilder.mockReturnValue(qb);
      const filters = { query: '50%', categoryId: IDS.category, ingredient: 'a_b', maxPrepTimeMinutes: 30, favoritesOnly: true };
      // Act
      await service.search(IDS.owner, filters);
      // Assert
      expect(qb.andWhere).toHaveBeenCalledTimes(6);
      expect(qb.skip).not.toHaveBeenCalled();
      expect(qb.andWhere).toHaveBeenCalledWith('recipe.name ILIKE :query', { query: '%50\\%%' });
      expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining('EXISTS (SELECT 1 FROM recipe_ingredients'), { ingredientName: '%a\\_b%' });
    });

    it('[BUG-14 corregido] maxPrepTimeMinutes=0 filtra', async () => {
      // Arrange
      const qb = mockQueryBuilder();
      recipes.createQueryBuilder.mockReturnValue(qb);
      // Act
      await service.search(IDS.owner, { maxPrepTimeMinutes: 0 });
      // Assert
      expect(qb.andWhere).toHaveBeenCalledWith('recipe.prepTimeMinutes <= :maxPrepTimeMinutes', { maxPrepTimeMinutes: 0 });
    });
  });

  describe('update', () => {
    const changes = () => tx.recipes.update.mock.calls[0][1];
    const withReference = () => aRecipe({ steps: [{ order: 0, content: 'x', referencedIngredients: [{ id: 'a' }] }] });

    it('sin colecciones solo actualiza los campos enviados', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ description: 'original' }));
      // Act
      await service.update(IDS.recipe, owner, { name: 'Pan nuevo' });
      // Assert
      expect(changes()).toMatchObject({ name: 'Pan nuevo', description: 'original', servings: 4 });
      for (const repo of [tx.photos, tx.ingredients, tx.steps]) expect(repo.delete).not.toHaveBeenCalled();
    });

    it('[BUG-08 corregido] escribe la categoría nueva', async () => {
      // Arrange
      const categoryId = IDS.missing;
      // Act
      await service.update(IDS.recipe, owner, { categoryId });
      // Assert
      expect(changes().categoryId).toBe(categoryId);
    });

    it.each(['description', 'videoUrl', 'prepTimeMinutes', 'cookTimeMinutes'])(
      '[BUG-19 corregido] %s: null lo borra',
      async (field) => {
        // Arrange
        recipes.findOne.mockResolvedValue(aRecipe({ [field]: 'algo' }));
        // Act
        await service.update(IDS.recipe, owner, { [field]: null } as any);
        // Assert
        expect(changes()[field]).toBeNull();
      },
    );

    it('reemplaza fotos, ingredientes y pasos dentro de la transacción', async () => {
      // Arrange
      const dto = { photos: [aPhoto()], ingredients: [anIngredientInput()], steps: [aStepInput({ referencedIngredientIndexes: [0] })] };
      // Act
      await service.update(IDS.recipe, owner, dto);
      // Assert
      for (const repo of [tx.photos, tx.ingredients, tx.steps]) {
        expect(repo.delete).toHaveBeenCalledWith({ recipeId: IDS.recipe });
        expect(repo.save.mock.calls[0][0][0]).toMatchObject({ recipeId: IDS.recipe });
      }
      expect(savedIn('steps')[0].referencedIngredients).toEqual([{ id: 'nuevo-0' }]);
      expect(recipes.delete).not.toHaveBeenCalled();
    });

    it('con solo pasos, las posiciones apuntan a los ingredientes actuales', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ ingredients: [{ id: 'actual-0' }] }));
      // Act
      await service.update(IDS.recipe, owner, { steps: [aStepInput({ referencedIngredientIndexes: [0] })] });
      // Assert
      expect(savedIn('steps')[0].referencedIngredients).toEqual([{ id: 'actual-0' }]);
    });

    it.each([
      ['foto no válida', { photos: [aPhoto({ extension: 'exe' })] }, aRecipe()],
      ['ingrediente sin nombre', { ingredients: [anIngredientInput({ freeTextName: '' })] }, aRecipe()],
      ['referencia fuera de la lista', { steps: [aStepInput({ referencedIngredientIndexes: [5] })] }, aRecipe()],
      ['cambiar ingredientes referenciados sin enviar los pasos', { ingredients: [anIngredientInput()] }, withReference()],
    ])('rechaza %s sin escribir nada', async (_caso, dto, current) => {
      // Arrange
      recipes.findOne.mockResolvedValue(current);
      // Act
      const act = service.update(IDS.recipe, owner, dto);
      // Assert
      await expect(act).rejects.toThrow(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('[BUG-03 corregido] un fallo a mitad llega a la transacción para que se deshaga', async () => {
      // Arrange
      tx.ingredients.save.mockRejectedValue(new Error('FK'));
      // Act
      const act = service.update(IDS.recipe, owner, { ingredients: [anIngredientInput()] });
      // Assert
      await expect(act).rejects.toThrow('FK');
      expect(transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('acciones', () => {
    it('reorderSteps asigna el índice a cada paso de ESA receta', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      await service.reorderSteps(IDS.recipe, owner, { orderedStepIds: [IDS.step, IDS.missing] });
      // Assert
      expect(steps.update).toHaveBeenCalledWith({ id: IDS.step, recipeId: IDS.recipe }, { order: 0 });
      expect(steps.update).toHaveBeenCalledWith({ id: IDS.missing, recipeId: IDS.recipe }, { order: 1 });
    });

    it.each([false, true])('toggleFavorite invierte el valor %s', async (initial) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ isFavorite: initial }));
      // Act
      const result = await service.toggleFavorite(IDS.recipe, owner);
      // Assert
      expect(result.isFavorite).toBe(!initial);
    });

    it.each([false, true])('setEnabled(%s) no borra, solo marca', async (value) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ isEnabled: !value }));
      // Act
      const result = await service.setEnabled(IDS.recipe, owner, value);
      // Assert
      expect(result.isEnabled).toBe(value);
      expect(recipes.delete).not.toHaveBeenCalled();
    });

    it.each([
      [8, 400],
      [2, 100],
      [3, 150],
    ])('scaleServings a %s porciones da %s g, sin persistir', async (servings, quantity) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      const result = await service.scaleServings(IDS.recipe, owner, servings);
      // Assert
      expect(result.ingredients[0].quantity).toBe(quantity);
      expect(result.servings).toBe(servings);
      expect(recipes.save).not.toHaveBeenCalled();
    });

    it.each([0, -3, 1.5, 101, NaN])('[BUG-13 corregido] scaleServings rechaza %s', async (servings) => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      const act = service.scaleServings(IDS.recipe, owner, servings);
      // Assert
      await expect(act).rejects.toThrow(BadRequestException);
    });
  });

  describe('compartir', () => {
    it('createShareLink genera un UUID', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      const { shareToken } = await service.createShareLink(IDS.recipe, owner);
      // Assert
      expect(shareToken).toMatch(/^[0-9a-f-]{36}$/);
      expect(recipes.save).toHaveBeenCalledTimes(1);
    });

    it('createShareLink reutiliza el existente', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ shareToken: 'ya-existe' }));
      // Act
      const result = await service.createShareLink(IDS.recipe, owner);
      // Assert
      expect(result).toEqual({ shareToken: 'ya-existe' });
      expect(recipes.save).not.toHaveBeenCalled();
    });

    it('[BUG-02 corregido] revocar guarda null', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ shareToken: 'activo' }));
      // Act
      await service.revokeShareLink(IDS.recipe, owner);
      // Assert
      expect(recipes.update).toHaveBeenCalledWith({ id: IDS.recipe }, { shareToken: null });
    });

    it('findByShareToken solo busca recetas habilitadas', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe());
      // Act
      await service.findByShareToken('t');
      // Assert
      expect(recipes.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { shareToken: 't', isEnabled: true } }));
    });

    it('el enlace público no incluye datos internos del dueño', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(aRecipe({ shareToken: 't', isFavorite: true }));
      // Act
      const result = await service.findByShareToken('t');
      // Assert
      expect(result.name).toBe('Pan casero');
      for (const field of ['ownerId', 'isFavorite', 'shareToken']) expect(result).not.toHaveProperty(field);
    });

    it('findByShareToken: 404 con enlace inválido', async () => {
      // Arrange
      recipes.findOne.mockResolvedValue(null);
      // Act
      const act = service.findByShareToken('no-existe');
      // Assert
      await expect(act).rejects.toThrow(NotFoundException);
    });
  });
});
