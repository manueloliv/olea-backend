import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimAndEscape } from '../../../common/validators/sanitize';

const ALLOWED_PHOTO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // techo absoluto a nivel DTO; el service aplica el límite real de .env
const MAX_BASE64_LENGTH = 7_000_000; // ~1.4x el tamaño en bytes por la codificación base64, más margen.

export class RecipePhotoInputDto {
  @MinLength(10)
  @MaxLength(MAX_BASE64_LENGTH)
  base64Data: string;

  @IsIn(ALLOWED_PHOTO_EXTENSIONS)
  extension: string;

  @IsInt()
  @IsPositive()
  @Max(MAX_PHOTO_SIZE_BYTES)
  sizeBytes: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4)
  order?: number;
}

export class RecipeIngredientInputDto {
  @IsOptional()
  @IsUUID()
  ingredientId?: string;

  @IsOptional()
  @TrimAndEscape()
  @MinLength(1)
  @MaxLength(100)
  freeTextName?: string;

  @IsNumber()
  @IsPositive()
  @Max(100_000)
  quantity: number;

  @IsUUID()
  measureId: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  allergenIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  order?: number;
}

export class PreparationStepInputDto {
  @TrimAndEscape()
  @MinLength(1)
  @MaxLength(4000)
  content: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(86_400)
  timerSeconds?: number;

  @IsInt()
  @Min(0)
  @Max(200)
  order: number;

  /** Posiciones (desde 0) dentro de `ingredients` de la misma receta. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(99, { each: true })
  referencedIngredientIndexes?: number[];

  /**
   * @deprecated Se ignora. Se sigue aceptando para que la web y la móvil
   * actuales no reciban 400; quitar cuando ambas usen las posiciones.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  referencedRecipeIngredientIds?: string[];
}

export class CreateRecipeDto {
  @TrimAndEscape()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @TrimAndEscape()
  @MaxLength(2000)
  description?: string;

  @IsUUID()
  categoryId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  prepTimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  cookTimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  servings?: number;

  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  videoUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RecipePhotoInputDto)
  photos?: RecipePhotoInputDto[];

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientInputDto)
  ingredients: RecipeIngredientInputDto[];

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PreparationStepInputDto)
  steps: PreparationStepInputDto[];
}

export class UpdateRecipeDto {
  @IsOptional()
  @TrimAndEscape()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @TrimAndEscape()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  prepTimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  cookTimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  servings?: number;

  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  videoUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RecipePhotoInputDto)
  photos?: RecipePhotoInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientInputDto)
  ingredients?: RecipeIngredientInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PreparationStepInputDto)
  steps?: PreparationStepInputDto[];
}

export class ReorderStepsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  orderedStepIds: string[];
}

/** Paginación opcional: sin `page` ni `limit` se devuelve la lista completa. */
export class PaginationDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SearchRecipeDto extends PaginationDto {
  @IsOptional()
  @Trim()
  @MaxLength(120)
  query?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Trim()
  @MaxLength(100)
  ingredient?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  maxPrepTimeMinutes?: number;

  // La conversión automática haría Boolean("false") === true: se lee el texto original.
  @IsOptional()
  @Transform(({ obj, key }) => (obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key]))
  @IsBoolean()
  favoritesOnly?: boolean;
}

export class ScaleRecipeDto {
  @IsInt()
  @Min(1)
  @Max(100)
  servings: number;
}
