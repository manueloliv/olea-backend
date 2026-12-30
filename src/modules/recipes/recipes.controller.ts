import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { RecipesService } from './recipes.service';
import {
  CreateRecipeDto,
  PaginationDto,
  ReorderStepsDto,
  ScaleRecipeDto,
  SearchRecipeDto,
  UpdateRecipeDto,
} from './dto/recipe.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PdfService } from '../pdf/pdf.service';

@UseGuards(JwtAuthGuard)
@Controller('recipes')
export class RecipesController {
  constructor(
    private readonly recipesService: RecipesService,
    private readonly pdfService: PdfService,
  ) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRecipeDto) {
    return this.recipesService.create(user.userId, dto);
  }

  @Get()
  findMine(@CurrentUser() user: AuthenticatedUser, @Query() pagination: PaginationDto) {
    return this.recipesService.findMine(user.userId, pagination);
  }

  // Las rutas literales van antes de ':id'.
  @Get('disabled')
  findDisabled(@CurrentUser() user: AuthenticatedUser, @Query() pagination: PaginationDto) {
    return this.recipesService.findDisabled(user.userId, pagination);
  }

  @Get('search')
  search(@CurrentUser() user: AuthenticatedUser, @Query() filters: SearchRecipeDto) {
    return this.recipesService.search(user.userId, filters);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.findOwnedOrFail(id, user);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecipeDto,
  ) {
    return this.recipesService.update(id, user, dto);
  }

  @Patch(':id/steps/reorder')
  reorderSteps(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderStepsDto,
  ) {
    return this.recipesService.reorderSteps(id, user, dto);
  }

  @Patch(':id/favorite')
  toggleFavorite(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.toggleFavorite(id, user);
  }

  @Patch(':id/disable')
  disable(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.setEnabled(id, user, false);
  }

  @Patch(':id/enable')
  enable(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.setEnabled(id, user, true);
  }

  @Get(':id/scale')
  scaleServings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ScaleRecipeDto,
  ) {
    return this.recipesService.scaleServings(id, user, query.servings);
  }

  @Post(':id/share')
  createShareLink(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.createShareLink(id, user);
  }

  @Delete(':id/share')
  revokeShareLink(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recipesService.revokeShareLink(id, user);
  }

  @Get(':id/pdf')
  async exportPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const recipe = await this.recipesService.findOwnedOrFail(id, user);
    const buffer = await this.pdfService.generateRecipePdf(recipe);

    // Nombre de archivo seguro para el header HTTP: los headers solo
    // aceptan ASCII imprimible, así que un nombre de receta con emoji,
    // comillas o ciertos acentos puede romper el Content-Disposition
    // (y hacer fallar la descarga con error 500). Se manda un fallback
    // ASCII para compatibilidad y el nombre real en UTF-8 vía filename*.
    const asciiFallback =
      recipe.name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\x20-\x7e]/g, '')
        .replace(/"/g, '')
        .trim() || 'receta';
    const utf8Name = encodeURIComponent(`${recipe.name}.pdf`);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${asciiFallback}.pdf"; filename*=UTF-8''${utf8Name}`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }
}