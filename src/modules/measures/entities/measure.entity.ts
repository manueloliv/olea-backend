import { Column, Entity } from 'typeorm';
import { numericTransformer } from '../../../common/entities/numeric.transformer';
import { BaseEntity } from '../../../common/entities/base.entity';
import { UnitType } from '../unit-type.enum';

/**
 * Medida configurable por admin: se muestra usando la abreviación junto
 * a la cantidad. `unitType` + `baseFactor` habilitan la conversión
 * automática entre medidas compatibles (ej. g ↔ oz, ml ↔ taza):
 * baseFactor = cuántas unidades base (gramos o mililitros) equivale 1
 * de esta medida. Medidas de tipo "unit" (ej. "unidad", "pizca") no son
 * convertibles entre sí salvo que compartan exactamente el mismo nombre base.
 */
@Entity('measures')
export class Measure extends BaseEntity {
  @Column({ unique: true })
  name: string;

  @Column({ nullable: true })
  description?: string;

  @Column()
  abbreviation: string;

  @Column({ name: 'unit_type', type: 'enum', enum: UnitType, default: UnitType.UNIT })
  unitType: UnitType;

  @Column({ name: 'base_factor', type: 'numeric', precision: 12, scale: 4, default: 1, transformer: numericTransformer })
  baseFactor: number;
}
