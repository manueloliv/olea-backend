import { Controller, Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Allergen } from './entities/allergen.entity';
import { CatalogService } from '../catalog/catalog.service';
import { CatalogController } from '../catalog/catalog.controller';
import { CreateAllergenDto, UpdateAllergenDto } from './dto/allergen.dto';

@Injectable()
export class AllergensService extends CatalogService<Allergen> {
  constructor(@InjectRepository(Allergen) repository: Repository<Allergen>) {
    super(repository);
  }
}

@Controller('allergens')
export class AllergensController extends CatalogController<Allergen>(CreateAllergenDto, UpdateAllergenDto) {
  constructor(service: AllergensService) {
    super(service);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Allergen])],
  controllers: [AllergensController],
  providers: [AllergensService],
  exports: [AllergensService],
})
export class AllergensModule {}
