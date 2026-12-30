import { AppDataSource } from '../../../src/database/data-source';
import { seedAdmin } from '../../../src/database/seed';
import { mockRepository } from '../../support/mocks';

describe('seedAdmin', () => {
  let repo: any;
  let found: jest.Mock;

  beforeEach(() => {
    repo = mockRepository();
    found = jest.fn();
    const qb: any = { getOne: found };
    qb.where = jest.fn(() => qb);
    repo.createQueryBuilder.mockReturnValue(qb);
    jest.spyOn(AppDataSource, 'getRepository').mockReturnValue(repo);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    process.env.ADMIN_EMAIL = '  Admin@Olea.APP ';
    process.env.ADMIN_PASSWORD = 'Clave1234';
  });

  it('crea el admin con el correo en minúsculas y la clave hasheada', async () => {
    // Arrange
    found.mockResolvedValue(null);
    // Act
    await seedAdmin();
    // Assert
    const saved = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({ email: 'admin@olea.app', role: 'admin' });
    expect(saved.passwordHash).not.toBe('Clave1234');
  });

  it.each([
    ['ya está en minúsculas', 'admin@olea.app', 0],
    ['se guardó con mayúsculas', 'Admin@Olea.app', 1],
  ])('no crea otro si el admin %s', async (_caso, email, updates) => {
    // Arrange
    found.mockResolvedValue({ id: '1', email });
    // Act
    await seedAdmin();
    // Assert
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledTimes(updates);
  });

  it.each(['ADMIN_EMAIL', 'ADMIN_PASSWORD'])('no hace nada si falta %s', async (name) => {
    // Arrange
    delete process.env[name];
    // Act
    await seedAdmin();
    // Assert
    expect(repo.save).not.toHaveBeenCalled();
  });
});
