import { Body, Get, Param, ParseUUIDPipe, Patch, Post, Type, UseGuards, ValidationPipe } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { BaseEntity } from '../../common/entities/base.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { VALIDATION_OPTIONS } from '../../common/validators/validation-options';

/**
 * Controlador base para catálogos administrables. Lectura disponible
 * para cualquier usuario autenticado (se usa en selects al crear
 * recetas); creación, edición y habilitar/deshabilitar son solo admin.
 *
 * Recibe los DTOs de cada catálogo: con un genérico, TypeScript no deja el
 * tipo en tiempo de ejecución y el ValidationPipe global no validaba nada.
 */
export function CatalogController<T extends BaseEntity>(createDto: Type<object>, updateDto: Type<object>) {
  const validateAs = (expectedType: Type<object>) => new ValidationPipe({ ...VALIDATION_OPTIONS, expectedType });

  abstract class CatalogControllerBase {
    constructor(protected readonly service: CatalogService<T>) {}

    @UseGuards(JwtAuthGuard)
    @Get()
    findAllEnabled() {
      return this.service.findAllEnabled();
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @Get('all')
    findAll() {
      return this.service.findAll();
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @Post()
    create(@Body(validateAs(createDto)) dto: any) {
      return this.service.create(dto);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @Patch(':id')
    update(@Param('id', ParseUUIDPipe) id: string, @Body(validateAs(updateDto)) dto: any) {
      return this.service.update(id, dto);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @Patch(':id/enable')
    enable(@Param('id', ParseUUIDPipe) id: string) {
      return this.service.setEnabled(id, true);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @Patch(':id/disable')
    disable(@Param('id', ParseUUIDPipe) id: string) {
      return this.service.setEnabled(id, false);
    }
  }

  return CatalogControllerBase;
}
