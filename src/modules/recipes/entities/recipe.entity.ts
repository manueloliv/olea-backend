import { Column, Entity, ManyToOne, JoinColumn, OneToMany, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { Category } from '../../categories/entities/category.entity';
import { RecipePhoto } from './recipe-photo.entity';
import { RecipeIngredient } from './recipe-ingredient.entity';
import { PreparationStep } from './preparation-step.entity';

@Entity('recipes')
@Index('idx_recipes_owner_id', ['ownerId'])
export class Recipe extends BaseEntity {
  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @ManyToOne(() => Category, { eager: true })
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({ name: 'category_id' })
  categoryId: string;

  @ManyToOne(() => User, (user) => user.recipes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'owner_id' })
  ownerId: string;

  @Column({ name: 'prep_time_minutes', type: 'int', nullable: true })
  prepTimeMinutes?: number;

  @Column({ name: 'cook_time_minutes', type: 'int', nullable: true })
  cookTimeMinutes?: number;

  @Column({ type: 'int', default: 4 })
  servings: number;

  @Column({ name: 'video_url', nullable: true })
  videoUrl?: string;

  @Column({ name: 'is_favorite', default: false })
  isFavorite: boolean;

  /** Token público opcional para compartir la receta por enlace (WhatsApp/Instagram/X). */
  @Column({ name: 'share_token', unique: true, nullable: true })
  shareToken?: string;

  @OneToMany(() => RecipePhoto, (photo) => photo.recipe, { cascade: true })
  photos: RecipePhoto[];

  @OneToMany(() => RecipeIngredient, (ri) => ri.recipe, { cascade: true })
  ingredients: RecipeIngredient[];

  @OneToMany(() => PreparationStep, (step) => step.recipe, { cascade: true })
  steps: PreparationStep[];
}
