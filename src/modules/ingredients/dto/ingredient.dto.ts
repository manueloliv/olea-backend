import { IsOptional, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/validators/sanitize';

export class CreateIngredientDto {
  @Trim()
  @MinLength(2)
  @MaxLength(80)
  name: string;
}

export class UpdateIngredientDto {
  @IsOptional()
  @Trim()
  @MinLength(2)
  @MaxLength(80)
  name?: string;
}
