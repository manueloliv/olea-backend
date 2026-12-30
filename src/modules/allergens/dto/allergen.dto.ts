import { IsOptional, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/validators/sanitize';

export class CreateAllergenDto {
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @Trim()
  @MinLength(1)
  @MaxLength(8)
  emoji: string;
}

export class UpdateAllergenDto {
  @IsOptional()
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Trim()
  @MinLength(1)
  @MaxLength(8)
  emoji?: string;
}
