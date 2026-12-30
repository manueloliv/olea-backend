import { Column, Entity, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Recipe } from './recipe.entity';

/** Foto de receta almacenada en base64 (máx. 5 por receta, validadas en el service). */
@Entity('recipe_photos')
@Index('idx_recipe_photos_recipe_id', ['recipeId'])
export class RecipePhoto extends BaseEntity {
  @ManyToOne(() => Recipe, (recipe) => recipe.photos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;

  @Column({ name: 'recipe_id' })
  recipeId: string;

  @Column({ name: 'base64_data', type: 'text' })
  base64Data: string;

  @Column()
  extension: string;

  @Column({ name: 'size_bytes', type: 'int' })
  sizeBytes: number;

  @Column({ type: 'int', default: 0 })
  order: number;
}
