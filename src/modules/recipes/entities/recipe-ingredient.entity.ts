import { Column, Entity, ManyToOne, JoinColumn, ManyToMany, JoinTable, Index } from 'typeorm';
import { numericTransformer } from '../../../common/entities/numeric.transformer';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Recipe } from './recipe.entity';
import { Ingredient } from '../../ingredients/entities/ingredient.entity';
import { Measure } from '../../measures/entities/measure.entity';
import { Allergen } from '../../allergens/entities/allergen.entity';

/**
 * Ingrediente dentro de una receta: usa el catálogo (ingredientId) o,
 * si el usuario no lo encuentra, un nombre libre (freeTextName).
 * Una sola medida por ingrediente; sin alternativas.
 */
@Entity('recipe_ingredients')
@Index('idx_recipe_ingredients_recipe_id', ['recipeId'])
export class RecipeIngredient extends BaseEntity {
  @ManyToOne(() => Recipe, (recipe) => recipe.ingredients, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;

  @Column({ name: 'recipe_id' })
  recipeId: string;

  @ManyToOne(() => Ingredient, { eager: true, nullable: true })
  @JoinColumn({ name: 'ingredient_id' })
  ingredient?: Ingredient;

  @Column({ name: 'ingredient_id', nullable: true })
  ingredientId?: string;

  @Column({ name: 'free_text_name', nullable: true })
  freeTextName?: string;

  @Column({ type: 'numeric', precision: 10, scale: 3, transformer: numericTransformer })
  quantity: number;

  @ManyToOne(() => Measure, { eager: true })
  @JoinColumn({ name: 'measure_id' })
  measure: Measure;

  @Column({ name: 'measure_id' })
  measureId: string;

  @ManyToMany(() => Allergen, { eager: true })
  @JoinTable({
    name: 'recipe_ingredient_allergens',
    joinColumn: { name: 'recipe_ingredient_id' },
    inverseJoinColumn: { name: 'allergen_id' },
  })
  allergens: Allergen[];

  @Column({ type: 'int', default: 0 })
  order: number;
}
