import { newDataSource, resetDatabase } from '../support/db';

describe('Migraciones', () => {
  it('crean todas las tablas y se pueden revertir', async () => {
    // Arrange
    await resetDatabase();
    const ds = await newDataSource().initialize();
    const tables = async () =>
      (await ds.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))
        .map((r: any) => r.tablename)
        .filter((t: string) => t !== 'migrations');
    // Act
    const created = await tables();
    for (let i = 0; i < ds.migrations.length; i++) await ds.undoLastMigration();
    const reverted = await tables();
    await ds.destroy();
    // Assert
    expect(created).toHaveLength(13);
    expect(reverted).toEqual([]);
  });

  it('crea los índices de las claves foráneas', async () => {
    // Arrange
    await resetDatabase();
    const ds = await newDataSource().initialize();
    // Act
    const rows = await ds.query("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'");
    await ds.destroy();
    // Assert
    const names = rows.map((r: any) => r.indexname);
    for (const name of ['idx_recipe_photos_recipe_id', 'idx_recipe_ingredients_recipe_id',
      'idx_preparation_steps_recipe_id', 'idx_refresh_tokens_user_id', 'idx_password_reset_codes_user_id']) {
      expect(names).toContain(name);
    }
  });
});
