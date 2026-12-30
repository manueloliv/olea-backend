import { createApp, Ctx } from '../support/app';
import { IDS } from '../support/builders';

describe('E2E Catálogos y salud', () => {
  let ctx: Ctx;
  let user: string;
  let admin: string;
  const catalogs = ['categories', 'ingredients', 'allergens', 'measures'];
  const call = (method: 'get' | 'post' | 'patch', url: string, auth: string, data?: object) =>
    ctx.http()[method](`/api${url}`).set('Authorization', auth).send(data);

  beforeAll(async () => {
    ctx = await createApp();
    [user, admin] = [await ctx.bearer('ana@olea.app'), await ctx.bearer('admin@olea.app')];
  });
  afterAll(async () => { await ctx?.app.close(); });

  it.each(catalogs)('%s: lectura para usuarios, administración solo admin', async (catalog) => {
    // Arrange
    const url = `/${catalog}`;
    // Act
    const statuses = [
      (await ctx.http().get(`/api${url}`)).status,
      (await call('get', url, user)).status,
      (await call('get', `${url}/all`, user)).status,
      (await call('get', `${url}/all`, admin)).status,
      (await call('post', url, user, { name: 'x' })).status,
      (await call('patch', `${url}/${IDS.missing}`, user, {})).status,
      (await call('patch', `${url}/${IDS.missing}/disable`, user)).status,
      (await call('patch', `${url}/${IDS.missing}/disable`, admin)).status,
    ];
    // Assert
    expect(statuses).toEqual([401, 200, 403, 200, 403, 403, 403, 404]);
  });

  it('el admin crea, edita, deshabilita y habilita una categoría', async () => {
    // Arrange
    const created = await call('post', '/categories', admin, { name: 'Sopas' }).expect(201);
    const url = `/categories/${created.body.id}`;
    // Act
    const edited = await call('patch', url, admin, { name: 'Caldos' });
    const disabled = await call('patch', `${url}/disable`, admin);
    const visible = await call('get', '/categories', user);
    const enabled = await call('patch', `${url}/enable`, admin);
    // Assert
    expect(edited.body.name).toBe('Caldos');
    expect(disabled.body.isEnabled).toBe(false);
    expect(visible.body.map((c: any) => c.id)).not.toContain(created.body.id);
    expect(enabled.body.isEnabled).toBe(true);
  });

  it('convierte medidas', async () => {
    // Arrange
    const query = `quantity=2&fromMeasureId=${ctx.seed.kilo.id}&toMeasureId=${ctx.seed.gram.id}`;
    // Act
    const res = await call('get', `/measures/convert?${query}`, user);
    // Assert
    expect(res.body).toEqual({ quantity: 2000, measureId: ctx.seed.gram.id });
  });

  it.each(catalogs)('%s: valida el body al crear y al editar', async (catalog) => {
    // Arrange
    const invalid = { name: '', isEnabled: false };
    // Act
    const created = await call('post', `/${catalog}`, admin, invalid);
    const updated = await call('patch', `/${catalog}/${IDS.missing}`, admin, { id: IDS.missing });
    // Assert
    expect([created.status, updated.status]).toEqual([400, 400]);
  });

  it.each([
    ['nombre duplicado', { name: 'Postres' }, 409],
    ['body vacío', {}, 400],
  ])('%s responde según el error', async (_caso, data, status) => {
    // Arrange: datos de la tabla
    // Act
    const res = await call('post', '/categories', admin, data);
    // Assert
    expect(res.status).toBe(status);
  });

  it('400 con un id que no es UUID', async () => {
    // Arrange
    const url = '/categories/abc/disable';
    // Act
    const res = await call('patch', url, admin);
    // Assert
    expect(res.status).toBe(400);
  });

  it('health responde sin autenticación', async () => {
    // Arrange: sin token
    // Act
    const res = await ctx.http().get('/api/health');
    // Assert
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });
});
