import { IsOptional, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/validators/sanitize';

export class CreateCategoryDto {
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @IsOptional()
  @Trim()
  @MaxLength(300)
  description?: string;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Trim()
  @MaxLength(300)
  description?: string;
}
