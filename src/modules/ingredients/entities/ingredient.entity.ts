import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/** Catálogo de ingredientes predefinidos. Si el usuario no encuentra uno, lo escribe libremente en la receta. */
@Entity('ingredients')
export class Ingredient extends BaseEntity {
  @Column({ unique: true })
  name: string;
}
