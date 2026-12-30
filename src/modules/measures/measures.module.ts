import { BadRequestException, Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Measure } from './entities/measure.entity';
import { CatalogService } from '../catalog/catalog.service';
import { CatalogController } from '../catalog/catalog.controller';
import { ConvertMeasureDto, CreateMeasureDto, UpdateMeasureDto } from './dto/measure.dto';
import { UnitType } from './unit-type.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class MeasuresService extends CatalogService<Measure> {
  constructor(@InjectRepository(Measure) repository: Repository<Measure>) {
    super(repository);
  }

  /**
   * Convierte una cantidad entre dos medidas compatibles usando su
   * `baseFactor` (cuánto vale 1 unidad de esa medida en la unidad
   * base de su `unitType`). Solo convierte medidas del mismo unitType.
   */
  async convert(dto: ConvertMeasureDto): Promise<{ quantity: number; measureId: string }> {
    const [from, to] = await Promise.all([
      this.findOneOrFail(dto.fromMeasureId),
      this.findOneOrFail(dto.toMeasureId),
    ]);

    if (from.unitType !== to.unitType) {
      throw new BadRequestException(
        `No se puede convertir entre "${from.name}" (${from.unitType}) y "${to.name}" (${to.unitType}).`,
      );
    }

    // Pizca, unidad o "al gusto" no equivalen entre sí.
    if (from.unitType === UnitType.UNIT && from.id !== to.id) {
      throw new BadRequestException(`No se puede convertir entre "${from.name}" y "${to.name}".`);
    }

    const baseQuantity = dto.quantity * Number(from.baseFactor);
    const converted = baseQuantity / Number(to.baseFactor);

    return { quantity: Number(converted.toFixed(4)), measureId: to.id };
  }
}

@Controller('measures')
export class MeasuresController extends CatalogController<Measure>(CreateMeasureDto, UpdateMeasureDto) {
  constructor(private readonly measuresService: MeasuresService) {
    super(measuresService);
  }

  @UseGuards(JwtAuthGuard)
  @Get('convert')
  convert(@Query() dto: ConvertMeasureDto) {
    return this.measuresService.convert(dto);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Measure])],
  controllers: [MeasuresController],
  providers: [MeasuresService],
  exports: [MeasuresService],
})
export class MeasuresModule {}
