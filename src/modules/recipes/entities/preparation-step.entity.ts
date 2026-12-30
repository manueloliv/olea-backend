import { Column, Entity, ManyToOne, JoinColumn, ManyToMany, JoinTable, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Recipe } from './recipe.entity';
import { RecipeIngredient } from './recipe-ingredient.entity';

/**
 * Paso de preparación. `content` guarda texto enriquecido (HTML simple:
 * negrita/cursiva/tachado) generado por el editor del cliente.
 * `order` habilita el reordenamiento por drag & drop.
 */
@Entity('preparation_steps')
@Index('idx_preparation_steps_recipe_id', ['recipeId'])
export class PreparationStep extends BaseEntity {
  @ManyToOne(() => Recipe, (recipe) => recipe.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;

  @Column({ name: 'recipe_id' })
  recipeId: string;

  @Column({ type: 'int' })
  order: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'timer_seconds', type: 'int', nullable: true })
  timerSeconds?: number;

  @ManyToMany(() => RecipeIngredient, { eager: true })
  @JoinTable({
    name: 'preparation_step_ingredients',
    joinColumn: { name: 'preparation_step_id' },
    inverseJoinColumn: { name: 'recipe_ingredient_id' },
  })
  referencedIngredients: RecipeIngredient[];
}
