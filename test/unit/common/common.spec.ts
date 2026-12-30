import { BadRequestException, HttpException, Logger } from '@nestjs/common';
import { configureApp } from '../../../src/app.setup';
import { CurrentUser } from '../../../src/common/decorators/current-user.decorator';
import { AllExceptionsFilter } from '../../../src/common/filters/all-exceptions.filter';
import { RolesGuard } from '../../../src/common/guards/roles.guard';
import { numericTransformer } from '../../../src/common/entities/numeric.transformer';
import { getDatabaseConnectionOptions } from '../../../src/config/database-connection';
import { HealthController } from '../../../src/modules/health/health.controller';

describe('RolesGuard', () => {
  const context = (user?: any): any => ({
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  });

  it.each([
    ['sin roles requeridos', undefined, undefined, true],
    ['lista de roles vacía', [], undefined, true],
    ['admin en ruta admin', ['admin'], { role: 'admin' }, true],
    ['user en ruta admin', ['admin'], { role: 'user' }, false],
    ['sin usuario', ['admin'], undefined, false],
  ])('%s', (_caso, roles, user, expected) => {
    // Arrange
    const guard = new RolesGuard({ getAllAndOverride: jest.fn(() => roles) } as any);
    // Act
    const result = guard.canActivate(context(user));
    // Assert
    expect(result).toBe(expected);
  });
});

describe('AllExceptionsFilter', () => {
  const run = (exception: unknown, nodeEnv = 'test') => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = nodeEnv;
    const filter = new AllExceptionsFilter();
    process.env.NODE_ENV = previous;
    const response: any = { json: jest.fn() };
    response.status = jest.fn(() => response);
    filter.catch(exception, { switchToHttp: () => ({ getResponse: () => response }) } as any);
    return { status: response.status.mock.calls[0][0], body: response.json.mock.calls[0][0] };
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it.each([
    ['HttpException con objeto', new BadRequestException('dato malo'), 400, 'dato malo'],
    ['HttpException con string', new HttpException('prohibido', 403), 403, 'prohibido'],
    ['Error desconocido (oculta detalle)', new Error('password=123'), 500, 'Ocurrió un error inesperado. Intenta de nuevo.'],
    ['valor no Error', 'texto', 500, 'Ocurrió un error inesperado. Intenta de nuevo.'],
  ])('%s', (_caso, exception, status, message) => {
    // Arrange: la excepción viene de la tabla
    // Act
    const result = run(exception);
    // Assert
    expect(result.status).toBe(status);
    expect(result.body).toMatchObject({ statusCode: status, message });
    expect(result.body.timestamp).toBeDefined();
  });

  it.each([
    ['23505', 409],
    ['23503', 400],
    ['23502', 400],
    ['22P02', 400],
    ['22003', 400],
    ['40001', 500],
  ])('[BUG-12 corregido] error de base %s responde %s sin detalles internos', (code, status) => {
    // Arrange
    const exception = Object.assign(new Error('detalle: tabla users'), { driverError: { code } });
    // Act
    const result = run(exception);
    // Assert
    expect(result.status).toBe(status);
    expect(result.body.message).not.toContain('users');
  });

  it.each([
    [413, 'El contenido enviado es demasiado grande.'],
    [415, 'La petición no es válida.'],
  ])('[BUG-12 corregido] error %s al leer el body', (status, message) => {
    // Arrange
    const exception = Object.assign(new Error('raw'), { status, expose: true });
    // Act
    const result = run(exception);
    // Assert
    expect(result.body).toMatchObject({ statusCode: status, message });
  });

  it('en producción oculta el mensaje de una HttpException 500', () => {
    // Arrange
    const exception = new HttpException('detalle interno', 500);
    // Act
    const result = run(exception, 'production');
    // Assert
    expect(result.body.message).toBe('Ocurrió un error inesperado. Intenta de nuevo.');
  });
});

describe('@CurrentUser', () => {
  it('devuelve request.user', () => {
    // Arrange
    class Probe {
      handler(@CurrentUser() _user: unknown) {}
    }
    const metadata = Reflect.getMetadata('__routeArguments__', Probe, 'handler');
    const { factory } = metadata[Object.keys(metadata)[0]];
    const context = { switchToHttp: () => ({ getRequest: () => ({ user: { userId: '1' } }) }) };
    // Act
    const result = factory(undefined, context);
    // Assert
    expect(result).toEqual({ userId: '1' });
  });
});

describe('getDatabaseConnectionOptions', () => {
  const original = { ...process.env };
  beforeEach(() => {
    for (const key of ['DB_HOST', 'DB_PORT', 'DB_USERNAME', 'DB_PASSWORD', 'DB_NAME', 'DB_SSL', 'DATABASE_URL']) {
      delete process.env[key];
    }
  });
  afterAll(() => {
    process.env = original;
  });

  it('usa variables sueltas si existe DB_HOST (con puerto y base por defecto)', () => {
    // Arrange
    process.env.DB_HOST = 'localhost';
    // Act
    const options = getDatabaseConnectionOptions();
    // Assert
    expect(options).toMatchObject({ host: 'localhost', port: 5432, database: 'postgres', ssl: false });
  });

  it('con DB_SSL_CA verifica el certificado del servidor', () => {
    // Arrange
    process.env.DB_HOST = 'localhost';
    process.env.DB_SSL = 'true';
    process.env.DB_SSL_CA = 'linea1\\nlinea2';
    // Act
    const options = getDatabaseConnectionOptions();
    delete process.env.DB_SSL_CA;
    // Assert
    expect(options.ssl).toEqual({ ca: 'linea1\nlinea2', rejectUnauthorized: true });
  });

  it('usa DATABASE_URL si no hay DB_HOST, con SSL si se pide', () => {
    // Arrange
    process.env.DATABASE_URL = 'postgres://u:p@h:6543/db';
    process.env.DB_SSL = 'true';
    // Act
    const options = getDatabaseConnectionOptions();
    // Assert
    expect(options).toMatchObject({ url: 'postgres://u:p@h:6543/db', ssl: { rejectUnauthorized: false } });
  });
});

describe('HealthController', () => {
  it.each([
    ['up', async () => [1]],
    ['down', async () => { throw new Error('sin conexión'); }],
  ])('informa database %s', async (expected, query) => {
    // Arrange
    const controller = new HealthController({ query } as any);
    // Act
    const result = await controller.check();
    // Assert
    expect(result).toMatchObject({ status: 'ok', database: expected });
  });
});

describe('numericTransformer (BUG-11 corregido)', () => {
  it.each([
    ['200.000', 200],
    ['0.333', 0.333],
    [null, null],
  ])('lee %s como %s', (stored, expected) => {
    // Arrange: valor como lo entrega PostgreSQL
    // Act
    const result = numericTransformer.from(stored);
    // Assert
    expect(result).toBe(expected);
  });

  it('escribe el número sin cambiarlo', () => {
    // Arrange
    const quantity = 2.5;
    // Act
    const result = numericTransformer.to(quantity);
    // Assert
    expect(result).toBe(2.5);
  });
});

describe('configureApp - TRUST_PROXY', () => {
  const fakeApp = () => {
    const server = { set: jest.fn() };
    const app: any = { getHttpAdapter: () => ({ getInstance: () => server }) };
    for (const method of ['use', 'enableCors', 'useGlobalPipes', 'useGlobalFilters', 'setGlobalPrefix']) app[method] = jest.fn();
    return { app, server };
  };

  afterEach(() => {
    delete process.env.TRUST_PROXY;
  });

  it('confía en el número de proxies indicado', () => {
    // Arrange
    process.env.TRUST_PROXY = '1';
    const { app, server } = fakeApp();
    // Act
    configureApp(app);
    // Assert
    expect(server.set).toHaveBeenCalledWith('trust proxy', 1);
  });

  it.each(['', '0', '-1', '1.5', 'true'])('no confía en ninguno con "%s"', (value) => {
    // Arrange
    process.env.TRUST_PROXY = value;
    const { app, server } = fakeApp();
    // Act
    configureApp(app);
    // Assert
    expect(server.set).not.toHaveBeenCalled();
  });
});
