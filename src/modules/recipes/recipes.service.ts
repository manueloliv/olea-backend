import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { randomUUID } from 'crypto';

/**
 * Nota de seguridad: los parámetros `:query`/`:ingredientName` de
 * TypeORM ya van bindeados (nunca se concatena el input del usuario
 * dentro del SQL), así que no hay riesgo de inyección SQL aquí. Esto
 * solo escapa `%` y `_` para que un nombre de receta que los contenga
 * literalmente no se interprete como comodín de ILIKE.
 */
function escapeLikeWildcards(value: string): string {
  return value.replace(/[%_\\]/g, (match) => `\\${match}`);
}
import { Recipe } from './entities/recipe.entity';
import { RecipePhoto } from './entities/recipe-photo.entity';
import { RecipeIngredient } from './entities/recipe-ingredient.entity';
import { PreparationStep } from './entities/preparation-step.entity';
import {
  CreateRecipeDto,
  PaginationDto,
  PreparationStepInputDto,
  RecipeIngredientInputDto,
  RecipePhotoInputDto,
  ReorderStepsDto,
  SearchRecipeDto,
  UpdateRecipeDto,
} from './dto/recipe.dto';
import { Role } from '../../common/enums/role.enum';

/** Se lee en cada uso para respetar la configuración cargada desde .env. */
function photoLimits() {
  return {
    maxCount: Number(process.env.MAX_PHOTOS_PER_RECIPE ?? 5),
    maxBytes: Number(process.env.MAX_PHOTO_SIZE_BYTES ?? 3 * 1024 * 1024),
    extensions: (process.env.ALLOWED_PHOTO_EXTENSIONS ?? 'jpg,jpeg,png,webp')
      .split(',')
      .map((ext) => ext.trim().toLowerCase()),
  };
}

/** Algunos clientes parten el base64 en varias líneas. */
const compactBase64 = (value: string) => value.replace(/\s/g, '');
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const DEFAULT_PAGE_SIZE = 20;

/** En los listados solo viaja la portada; todas las fotos se piden con el detalle. */
const COVER_ONLY = `photo.id = (SELECT p.id FROM recipe_photos p
  WHERE p.recipe_id = recipe.id ORDER BY p."order", p.created_at, p.id LIMIT 1)`;

@Injectable()
export class RecipesService {
  constructor(
    @InjectRepository(Recipe)
    private readonly recipesRepository: Repository<Recipe>,
    @InjectRepository(RecipePhoto)
    private readonly photosRepository: Repository<RecipePhoto>,
    @InjectRepository(RecipeIngredient)
    private readonly recipeIngredientsRepository: Repository<RecipeIngredient>,
    @InjectRepository(PreparationStep)
    private readonly stepsRepository: Repository<PreparationStep>,
  ) {}

  async create(ownerId: string, dto: CreateRecipeDto): Promise<Recipe> {
    this.validatePhotos(dto.photos);
    this.validateIngredients(dto.ingredients);
    this.validateStepReferences(dto.steps, dto.ingredients.length);

    // Todo o nada: si algo falla no queda una receta a medias.
    const id = await this.recipesRepository.manager.transaction(async (manager) => {
      const recipes = manager.getRepository(Recipe);
      const recipe = await recipes.save(
        recipes.create({
          name: dto.name,
          description: dto.description,
          categoryId: dto.categoryId,
          ownerId,
          prepTimeMinutes: dto.prepTimeMinutes,
          cookTimeMinutes: dto.cookTimeMinutes,
          servings: dto.servings ?? 4,
          videoUrl: dto.videoUrl,
        }),
      );
      await this.insertPhotos(manager, recipe.id, dto.photos ?? []);
      const ingredients = await this.insertIngredients(manager, recipe.id, dto.ingredients);
      await this.insertSteps(manager, recipe.id, dto.steps, ingredients);
      return recipe.id;
    });

    return this.findOwnedOrFail(id, { userId: ownerId, role: Role.USER });
  }

  async findOwnedOrFail(id: string, requester: { userId: string; role: string }): Promise<Recipe> {
    const recipe = await this.recipesRepository.findOne({
      where: { id },
      relations: {
        photos: true,
        category: true,
        ingredients: true,
        steps: true,
      },
      order: {
        photos: { order: 'ASC' },
        ingredients: { order: 'ASC' },
        steps: { order: 'ASC' },
      },
    });
    if (!recipe) throw new NotFoundException('Receta no encontrada.');
    if (recipe.ownerId !== requester.userId && requester.role !== Role.ADMIN) {
      throw new ForbiddenException('No tienes acceso a esta receta.');
    }
    return recipe;
  }

  findMine(ownerId: string, pagination: PaginationDto = {}): Promise<Recipe[]> {
    return this.paginate(this.listQuery(ownerId, true), pagination).getMany();
  }

  findDisabled(ownerId: string, pagination: PaginationDto = {}): Promise<Recipe[]> {
    return this.paginate(this.listQuery(ownerId, false), pagination).getMany();
  }

  async search(ownerId: string, filters: SearchRecipeDto): Promise<Recipe[]> {
    const qb = this.listQuery(ownerId, true)
      .leftJoinAndSelect('recipe.ingredients', 'recipeIngredient')
      .leftJoinAndSelect('recipeIngredient.ingredient', 'ingredient');

    if (filters.query) {
      qb.andWhere('recipe.name ILIKE :query', { query: `%${escapeLikeWildcards(filters.query)}%` });
    }
    if (filters.categoryId) {
      qb.andWhere('recipe.categoryId = :categoryId', { categoryId: filters.categoryId });
    }
    if (filters.maxPrepTimeMinutes !== undefined) {
      qb.andWhere('recipe.prepTimeMinutes <= :maxPrepTimeMinutes', {
        maxPrepTimeMinutes: filters.maxPrepTimeMinutes,
      });
    }
    if (filters.favoritesOnly) {
      qb.andWhere('recipe.isFavorite = true');
    }
    if (filters.ingredient) {
      qb.andWhere(
        // Subconsulta: filtrar el join recortaría la lista de ingredientes devuelta.
        `EXISTS (SELECT 1 FROM recipe_ingredients ri
           LEFT JOIN ingredients i ON i.id = ri.ingredient_id
           WHERE ri.recipe_id = recipe.id
             AND (i.name ILIKE :ingredientName OR ri.free_text_name ILIKE :ingredientName))`,
        { ingredientName: `%${escapeLikeWildcards(filters.ingredient)}%` },
      );
    }

    return this.paginate(qb, filters).getMany();
  }

  /** Recetas propias, de la más nueva a la más antigua. */
  private listQuery(ownerId: string, isEnabled: boolean) {
    return this.recipesRepository
      .createQueryBuilder('recipe')
      .leftJoinAndSelect('recipe.category', 'category')
      .leftJoinAndSelect('recipe.photos', 'photo', COVER_ONLY)
      .where('recipe.ownerId = :ownerId', { ownerId })
      .andWhere('recipe.isEnabled = :isEnabled', { isEnabled })
      .orderBy('recipe.createdAt', 'DESC')
      .addOrderBy('recipe.id', 'ASC');
  }

  private paginate(qb: SelectQueryBuilder<Recipe>, { page, limit }: PaginationDto) {
    if (page === undefined && limit === undefined) return qb;
    const size = limit ?? DEFAULT_PAGE_SIZE;
    // skip/take paginan recetas, no filas del join.
    return qb.skip(((page ?? 1) - 1) * size).take(size);
  }

  async update(
    id: string,
    requester: { userId: string; role: string },
    dto: UpdateRecipeDto,
  ): Promise<Recipe> {
    const recipe = await this.findOwnedOrFail(id, requester);
    if (dto.photos) this.validatePhotos(dto.photos);
    if (dto.ingredients) this.validateIngredients(dto.ingredients);
    if (dto.steps) {
      this.validateStepReferences(dto.steps, (dto.ingredients ?? recipe.ingredients).length);
    } else if (dto.ingredients && recipe.steps.some((s) => s.referencedIngredients?.length)) {
      // Reemplazar los ingredientes sin los pasos borraría sus referencias en silencio.
      throw new BadRequestException(
        'Los pasos usan estos ingredientes: envía también los pasos al cambiarlos.',
      );
    }

    // En los campos opcionales, no enviar el campo lo conserva y enviar null lo borra.
    const keepIfAbsent = <T>(value: T | undefined, current: T): T =>
      value === undefined ? current : value;

    await this.recipesRepository.manager.transaction(async (manager) => {
      // update() y no save(): con la relación cargada, save() ignoraba la categoría nueva.
      await manager.getRepository(Recipe).update(
        { id },
        {
          name: dto.name ?? recipe.name,
          categoryId: dto.categoryId ?? recipe.categoryId,
          servings: dto.servings ?? recipe.servings,
          description: keepIfAbsent(dto.description, recipe.description),
          prepTimeMinutes: keepIfAbsent(dto.prepTimeMinutes, recipe.prepTimeMinutes),
          cookTimeMinutes: keepIfAbsent(dto.cookTimeMinutes, recipe.cookTimeMinutes),
          videoUrl: keepIfAbsent(dto.videoUrl, recipe.videoUrl),
        },
      );

      if (dto.photos) {
        await manager.getRepository(RecipePhoto).delete({ recipeId: id });
        await this.insertPhotos(manager, id, dto.photos);
      }

      let ingredients: { id: string }[] = recipe.ingredients;
      if (dto.ingredients) {
        await manager.getRepository(RecipeIngredient).delete({ recipeId: id });
        ingredients = await this.insertIngredients(manager, id, dto.ingredients);
      }

      if (dto.steps) {
        await manager.getRepository(PreparationStep).delete({ recipeId: id });
        await this.insertSteps(manager, id, dto.steps, ingredients);
      }
    });

    return this.findOwnedOrFail(id, requester);
  }

  async reorderSteps(
    id: string,
    requester: { userId: string; role: string },
    dto: ReorderStepsDto,
  ): Promise<void> {
    await this.findOwnedOrFail(id, requester);
    await Promise.all(
      dto.orderedStepIds.map((stepId, index) =>
        this.stepsRepository.update({ id: stepId, recipeId: id }, { order: index }),
      ),
    );
  }

  async toggleFavorite(
    id: string,
    requester: { userId: string; role: string },
  ): Promise<Recipe> {
    const recipe = await this.findOwnedOrFail(id, requester);
    recipe.isFavorite = !recipe.isFavorite;
    return this.recipesRepository.save(recipe);
  }

  async setEnabled(
    id: string,
    requester: { userId: string; role: string },
    isEnabled: boolean,
  ): Promise<Recipe> {
    const recipe = await this.findOwnedOrFail(id, requester);
    recipe.isEnabled = isEnabled;
    return this.recipesRepository.save(recipe);
  }

  /**
   * Recalcula las cantidades de ingredientes de forma proporcional al
   * cambiar el número de porciones deseadas (no persiste el cambio,
   * solo devuelve la receta escalada para mostrar en pantalla).
   */
  async scaleServings(
    id: string,
    requester: { userId: string; role: string },
    desiredServings: number,
  ): Promise<Recipe> {
    if (!Number.isInteger(desiredServings) || desiredServings < 1 || desiredServings > 100) {
      throw new BadRequestException('El número de porciones debe ser un entero entre 1 y 100.');
    }
    const recipe = await this.findOwnedOrFail(id, requester);
    const factor = desiredServings / recipe.servings;
    recipe.ingredients = recipe.ingredients.map((ingredient) => ({
      ...ingredient,
      quantity: Number((ingredient.quantity * factor).toFixed(3)),
    }));
    recipe.servings = desiredServings;
    return recipe;
  }

  /** Genera (o reutiliza) el token público para compartir la receta por enlace. */
  async createShareLink(
    id: string,
    requester: { userId: string; role: string },
  ): Promise<{ shareToken: string }> {
    const recipe = await this.findOwnedOrFail(id, requester);
    if (!recipe.shareToken) {
      recipe.shareToken = randomUUID();
      await this.recipesRepository.save(recipe);
    }
    return { shareToken: recipe.shareToken };
  }

  async revokeShareLink(id: string, requester: { userId: string; role: string }): Promise<void> {
    const recipe = await this.findOwnedOrFail(id, requester);
    // Tiene que ser null: TypeORM ignora los undefined y el enlace seguiría activo.
    await this.recipesRepository.update({ id: recipe.id }, { shareToken: null as unknown as string });
  }

  /** Lectura pública (sin auth) de una receta compartida por enlace. */
  async findByShareToken(shareToken: string): Promise<Recipe> {
    const recipe = await this.recipesRepository.findOne({
      where: { shareToken, isEnabled: true },
      relations: {
        photos: true,
        category: true,
        ingredients: true,
        steps: true,
      },
      order: {
        photos: { order: 'ASC' },
        ingredients: { order: 'ASC' },
        steps: { order: 'ASC' },
      },
    });
    if (!recipe) throw new NotFoundException('Enlace inválido o receta no disponible.');
    // Quien abre el enlace solo necesita la receta, no los datos de su dueño.
    const { ownerId, isFavorite, shareToken: _token, ...publicData } = recipe;
    return publicData as Recipe;
  }

  private async insertPhotos(manager: EntityManager, recipeId: string, photos: RecipePhotoInputDto[]) {
    const repository = manager.getRepository(RecipePhoto);
    await repository.save(
      photos.map((p, idx) => {
        const base64Data = compactBase64(p.base64Data);
        return repository.create({
          ...p,
          base64Data,
          sizeBytes: Buffer.byteLength(base64Data, 'base64'), // el peso real, no el declarado
          recipeId,
          order: p.order ?? idx,
        });
      }),
    );
  }

  private insertIngredients(manager: EntityManager, recipeId: string, inputs: RecipeIngredientInputDto[]) {
    const repository = manager.getRepository(RecipeIngredient);
    return repository.save(
      inputs.map((i, idx) =>
        repository.create({
          recipeId,
          ingredientId: i.ingredientId,
          freeTextName: i.freeTextName,
          quantity: i.quantity,
          measureId: i.measureId,
          allergens: (i.allergenIds ?? []).map((id) => ({ id })) as any,
          order: i.order ?? idx,
        }),
      ),
    );
  }

  /** `ingredients` va en el mismo orden que las posiciones que usan los pasos. */
  private async insertSteps(
    manager: EntityManager,
    recipeId: string,
    inputs: PreparationStepInputDto[],
    ingredients: { id: string }[],
  ) {
    const repository = manager.getRepository(PreparationStep);
    await repository.save(
      inputs.map((s) =>
        repository.create({
          recipeId,
          content: s.content,
          timerSeconds: s.timerSeconds,
          order: s.order,
          referencedIngredients: (s.referencedIngredientIndexes ?? []).map((index) => ({
            id: ingredients[index].id,
          })) as any,
        }),
      ),
    );
  }

  private validateStepReferences(steps: PreparationStepInputDto[], ingredientCount: number): void {
    const invalid = steps.some((s) =>
      (s.referencedIngredientIndexes ?? []).some((index) => index >= ingredientCount),
    );
    if (invalid) {
      throw new BadRequestException('Un paso referencia un ingrediente que no está en la lista.');
    }
  }

  private validatePhotos(photos?: { extension: string; base64Data: string }[]): void {
    if (!photos) return;
    const { maxCount, maxBytes, extensions } = photoLimits();
    if (photos.length > maxCount) {
      throw new BadRequestException(`Máximo ${maxCount} fotos por receta.`);
    }
    for (const photo of photos) {
      const ext = photo.extension.toLowerCase().replace('.', '');
      if (!extensions.includes(ext)) {
        throw new BadRequestException(`Extensión de imagen no permitida: ${ext}`);
      }
      const base64 = compactBase64(photo.base64Data);
      if (!BASE64.test(base64)) {
        throw new BadRequestException('Una de las fotos no es un base64 válido.');
      }
      if (Buffer.byteLength(base64, 'base64') > maxBytes) {
        throw new BadRequestException('Una de las fotos supera el peso máximo permitido.');
      }
    }
  }

  private validateIngredients(
    ingredients: { ingredientId?: string; freeTextName?: string }[],
  ): void {
    for (const ingredient of ingredients) {
      if (!ingredient.ingredientId && !ingredient.freeTextName) {
        throw new BadRequestException(
          'Cada ingrediente debe tener un ingrediente del catálogo o un nombre escrito libremente.',
        );
      }
    }
  }
}