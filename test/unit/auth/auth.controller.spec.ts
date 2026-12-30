import { AuthController } from '../../../src/modules/auth/auth.controller';
import { JwtRefreshStrategy } from '../../../src/modules/auth/strategies/jwt-refresh.strategy';
import { JwtStrategy } from '../../../src/modules/auth/strategies/jwt.strategy';
import { IDS } from '../../support/builders';

describe('AuthController', () => {
  let service: any;
  let controller: AuthController;
  const user = { userId: IDS.owner, email: 'ana@olea.app', role: 'user' };

  beforeEach(() => {
    service = Object.fromEntries(
      ['register', 'login', 'refresh', 'logout', 'forgotPassword', 'resetPassword'].map((m) => [m, jest.fn(async () => m)]),
    );
    controller = new AuthController(service);
  });

  it.each(['register', 'login', 'forgotPassword', 'resetPassword'])('%s delega el DTO al servicio', async (method) => {
    // Arrange
    const dto = { email: 'ana@olea.app' };
    // Act
    const result = await (controller as any)[method](dto);
    // Assert
    expect(result).toBe(method);
    expect(service[method]).toHaveBeenCalledWith(dto);
  });

  it('refresh usa el usuario y token que deja la estrategia', async () => {
    // Arrange
    const req: any = { user: { userId: IDS.owner, refreshToken: 'rt' } };
    // Act
    await controller.refresh(req);
    // Assert
    expect(service.refresh).toHaveBeenCalledWith(IDS.owner, 'rt');
  });

  it('logout revoca el token del usuario autenticado', async () => {
    // Arrange
    const dto = { refreshToken: 'rt' };
    // Act
    await controller.logout(user, dto);
    // Assert
    expect(service.logout).toHaveBeenCalledWith(IDS.owner, 'rt');
  });

  it('propaga el error del servicio', async () => {
    // Arrange
    service.login.mockRejectedValue(new Error('fallo'));
    // Act
    const act = controller.login({ email: 'a@b.com', password: 'x' });
    // Assert
    await expect(act).rejects.toThrow('fallo');
  });
});

describe('Estrategias JWT', () => {
  const payload = { sub: IDS.owner, email: 'ana@olea.app', role: 'user' };

  it('access: transforma el payload en el usuario autenticado', () => {
    // Arrange
    const strategy = new JwtStrategy();
    // Act
    const result = strategy.validate(payload);
    // Assert
    expect(result).toEqual({ userId: IDS.owner, email: 'ana@olea.app', role: 'user' });
  });

  it('refresh: añade el token recibido en el body', () => {
    // Arrange
    const strategy = new JwtRefreshStrategy();
    // Act
    const result = strategy.validate({ body: { refreshToken: 'rt' } } as any, payload);
    // Assert
    expect(result).toMatchObject({ userId: IDS.owner, refreshToken: 'rt' });
  });
});
