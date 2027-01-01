import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/** Catǭlogo de ingredientes predefinidos. Si el usuario no encuentra uno, lo escribe libremente en la receta. */
@Entity('ingredients')
export class Ingredient extends BaseEntity {
  @Column({ unique: true })
  name: string;

  @Column({ nullable: true })
  emoji?: string;
}
