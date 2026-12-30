import { NotFoundException } from '@nestjs/common';
import { DeepPartial, Repository } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';

/**
 * Servicio base para catálogos administrables (medidas, categorías,
 * ingredientes, alérgenos): mismo CRUD y patrón de soft-delete
 * (deshabilitar / habilitar) para todos.
 */
export abstract class CatalogService<T extends BaseEntity> {
  protected constructor(protected readonly repository: Repository<T>) {}

  findAllEnabled(): Promise<T[]> {
    return this.repository.find({ where: { isEnabled: true } as any });
  }

  findAll(): Promise<T[]> {
    return this.repository.find();
  }

  async findOneOrFail(id: string): Promise<T> {
    const entity = await this.repository.findOne({ where: { id } as any });
    if (!entity) throw new NotFoundException('Registro no encontrado.');
    return entity;
  }

  create(data: DeepPartial<T>): Promise<T> {
    const entity = this.repository.create(data);
    return this.repository.save(entity);
  }

  async update(id: string, data: DeepPartial<T>): Promise<T> {
    const entity = await this.findOneOrFail(id);
    Object.assign(entity, data);
    return this.repository.save(entity);
  }

  async setEnabled(id: string, isEnabled: boolean): Promise<T> {
    const entity = await this.findOneOrFail(id);
    (entity as any).isEnabled = isEnabled;
    return this.repository.save(entity);
  }
}
