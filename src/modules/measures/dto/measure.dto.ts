import { IsEnum, IsNumber, IsOptional, IsPositive, IsUUID, Max, MaxLength, MinLength } from 'class-validator';
import { UnitType } from '../unit-type.enum';
import { Trim } from '../../../common/validators/sanitize';

export class CreateMeasureDto {
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @IsOptional()
  @Trim()
  @MaxLength(300)
  description?: string;

  @Trim()
  @MinLength(1)
  @MaxLength(10)
  abbreviation: string;

  @IsEnum(UnitType)
  unitType: UnitType;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000)
  baseFactor: number;
}

export class UpdateMeasureDto {
  @IsOptional()
  @Trim()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Trim()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @Trim()
  @MinLength(1)
  @MaxLength(10)
  abbreviation?: string;

  @IsOptional()
  @IsEnum(UnitType)
  unitType?: UnitType;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(1_000_000)
  baseFactor?: number;
}

export class ConvertMeasureDto {
  @IsNumber()
  @IsPositive()
  @Max(1_000_000)
  quantity: number;

  @IsUUID()
  fromMeasureId: string;

  @IsUUID()
  toMeasureId: string;
}
