import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AuthService } from '../../src/modules/auth/auth.service';
import { PasswordResetCode } from '../../src/modules/auth/entities/password-reset-code.entity';
import { RefreshToken } from '../../src/modules/auth/entities/refresh-token.entity';
import { User } from '../../src/modules/users/entities/user.entity';
import { UsersService } from '../../src/modules/users/users.service';
import { newDataSource, PASSWORD, resetDatabase, Seed, seedBase } from '../support/db';

describe('AuthService + PostgreSQL', () => {
  let ds: DataSource;
  let service: AuthService;
  let seed: Seed;
  let mail: { sendPasswordResetCode: jest.Mock };
  const login = () => service.login({ email: 'ana@olea.app', password: PASSWORD });

  beforeAll(async () => {
    await resetDatabase();
    ds = await newDataSource().initialize();
  });

  beforeEach(async () => {
    await ds.query('TRUNCATE users, categories, measures, ingredients, allergens CASCADE');
    seed = await seedBase(ds);
    mail = { sendPasswordResetCode: jest.fn() };
    service = new AuthService(
      new UsersService(ds.getRepository(User)),
      new JwtService({}),
      mail as any,
      ds.getRepository(RefreshToken),
      ds.getRepository(PasswordResetCode),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('recupera la contraseña con el código y cierra las sesiones', async () => {
    // Arrange
    await login();
    await service.forgotPassword({ email: 'ana@olea.app' });
    const code = mail.sendPasswordResetCode.mock.calls[0][1];
    // Act
    await service.resetPassword({ email: 'ana@olea.app', code, newPassword: 'Nueva1234', confirmPassword: 'Nueva1234' });
    // Assert
    await expect(login()).rejects.toThrow(UnauthorizedException);
    await expect(service.login({ email: 'ana@olea.app', password: 'Nueva1234' })).resolves.toHaveProperty('accessToken');
    expect(await ds.getRepository(RefreshToken).count({ where: { userId: seed.ana.id, revoked: false } })).toBe(1);
  });

  it('un código solo sirve una vez', async () => {
    // Arrange
    await service.forgotPassword({ email: 'ana@olea.app' });
    const code = mail.sendPasswordResetCode.mock.calls[0][1];
    const reset = { email: 'ana@olea.app', code, newPassword: 'Nueva1234', confirmPassword: 'Nueva1234' };
    await service.resetPassword(reset);
    // Act
    const act = service.resetPassword(reset);
    // Assert
    await expect(act).rejects.toThrow('Código inválido o expirado.');
  });

  it('un refresh token ya usado no vuelve a servir', async () => {
    // Arrange
    const first = await login();
    await service.refresh(seed.ana.id, first.refreshToken);
    // Act
    const act = service.refresh(seed.ana.id, first.refreshToken);
    // Assert
    await expect(act).rejects.toThrow(UnauthorizedException);
  });

  it('dos renovaciones simultáneas con el mismo token: solo una funciona', async () => {
    // Arrange
    const { refreshToken } = await login();
    // Act
    const results = await Promise.allSettled([
      service.refresh(seed.ana.id, refreshToken),
      service.refresh(seed.ana.id, refreshToken),
    ]);
    // Assert
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  const reset = (code: string) =>
    service.resetPassword({ email: 'ana@olea.app', code, newPassword: 'Nueva1234', confirmPassword: 'Nueva1234' });
  const requestCode = async (): Promise<string> => {
    await service.forgotPassword({ email: 'ana@olea.app' });
    const { calls } = mail.sendPasswordResetCode.mock;
    return calls[calls.length - 1][1];
  };
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

  it('guarda el código hasheado, nunca en texto plano', async () => {
    // Arrange
    const code = await requestCode();
    // Act
    const stored = await ds.getRepository(PasswordResetCode).findOneByOrFail({ userId: seed.ana.id });
    // Assert
    expect(stored.code).not.toBe(code);
    expect(stored.code).toHaveLength(60);
  });

  it('pedir un código nuevo anula el anterior', async () => {
    // Arrange
    const first = await requestCode();
    await requestCode();
    // Act
    const act = reset(first);
    // Assert
    await expect(act).rejects.toThrow('Código inválido o expirado.');
  });

  it('tras 5 fallos el código correcto ya no sirve', async () => {
    // Arrange
    const code = await requestCode();
    for (let i = 0; i < 5; i++) await expect(reset(wrong(code))).rejects.toBeDefined();
    // Act
    const act = reset(code);
    // Assert
    await expect(act).rejects.toThrow('Código inválido o expirado.');
  });

  it('20 intentos en paralelo no superan el límite de 5', async () => {
    // Arrange
    const code = await requestCode();
    // Act
    await Promise.allSettled(Array.from({ length: 20 }, () => reset(wrong(code))));
    // Assert
    const stored = await ds.getRepository(PasswordResetCode).findOneByOrFail({ userId: seed.ana.id });
    expect(stored.attempts).toBe(5);
  });
});
