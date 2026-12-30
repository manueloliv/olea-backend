import { Controller, Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ingredient } from './entities/ingredient.entity';
import { CatalogService } from '../catalog/catalog.service';
import { CatalogController } from '../catalog/catalog.controller';
import { CreateIngredientDto, UpdateIngredientDto } from './dto/ingredient.dto';

@Injectable()
export class IngredientsService extends CatalogService<Ingredient> {
  constructor(@InjectRepository(Ingredient) repository: Repository<Ingredient>) {
    super(repository);
  }
}

@Controller('ingredients')
export class IngredientsController extends CatalogController<Ingredient>(CreateIngredientDto, UpdateIngredientDto) {
  constructor(service: IngredientsService) {
    super(service);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Ingredient])],
  controllers: [IngredientsController],
  providers: [IngredientsService],
  exports: [IngredientsService],
})
export class IngredientsModule {}
