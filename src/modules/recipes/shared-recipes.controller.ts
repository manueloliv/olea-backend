import { Controller, Get, Param } from '@nestjs/common';
import { RecipesService } from './recipes.service';

/** Sin auth: vista de solo lectura de una receta compartida por enlace. */
@Controller('public/recipes')
export class SharedRecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Get(':shareToken')
  findByShareToken(@Param('shareToken') shareToken: string) {
    return this.recipesService.findByShareToken(shareToken);
  }
}
