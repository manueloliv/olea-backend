import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/** Alérgeno/restricción (vegano, sin gluten...), se muestra como emoji en la UI. */
@Entity('allergens')
export class Allergen extends BaseEntity {
  @Column({ unique: true })
  name: string;

  @Column()
  emoji: string;
}
