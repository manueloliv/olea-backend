import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Recipe } from './entities/recipe.entity';
import { RecipePhoto } from './entities/recipe-photo.entity';
import { RecipeIngredient } from './entities/recipe-ingredient.entity';
import { PreparationStep } from './entities/preparation-step.entity';
import { RecipesService } from './recipes.service';
import { RecipesController } from './recipes.controller';
import { SharedRecipesController } from './shared-recipes.controller';
import { PdfModule } from '../pdf/pdf.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recipe, RecipePhoto, RecipeIngredient, PreparationStep]),
    PdfModule,
  ],
  controllers: [RecipesController, SharedRecipesController],
  providers: [RecipesService],
  exports: [RecipesService],
})
export class RecipesModule {}
