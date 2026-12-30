import { createApp, Ctx } from '../support/app';
import { aPhoto, aStepInput, anIngredientInput, IDS, WEBP_1X1 } from '../support/builders';

describe('E2E Recetas', () => {
  let ctx: Ctx;
  let ana: string;
  let beto: string;
  let admin: string;
  let recipeId: string;

  const body = (o: any = {}) => ({
    name: 'Pan casero',
    categoryId: ctx.seed.bread.id,
    ingredients: [anIngredientInput({ measureId: ctx.seed.gram.id })],
    steps: [aStepInput()],
    ...o,
  });
  const get = (url: string, auth = ana) => ctx.http().get(`/api${url}`).set('Authorization', auth);
  const send = (method: 'post' | 'patch' | 'delete', url: string, data?: object, auth = ana) =>
    ctx.http()[method](`/api${url}`).set('Authorization', auth).send(data);

  beforeAll(async () => {
    ctx = await createApp();
    [ana, beto, admin] = [await ctx.bearer('ana@olea.app'), await ctx.bearer('beto@olea.app'), await ctx.bearer('admin@olea.app')];
  });
  beforeEach(async () => {
    recipeId = (await send('post', '/recipes', body()).expect(201)).body.id;
  });
  afterAll(async () => { await ctx?.app.close(); });

  it.each([
    ['get', '/recipes'], ['post', '/recipes'], ['get', '/recipes/search'], ['get', '/recipes/disabled'],
    ['get', `/recipes/${IDS.missing}`], ['patch', `/recipes/${IDS.missing}`], ['get', `/recipes/${IDS.missing}/pdf`],
  ])('401 sin token: %s %s', async (method, url) => {
    // Arrange: ruta de la tabla
    // Act
    const res = await (ctx.http() as any)[method](`/api${url}`);
    // Assert
    expect(res.status).toBe(401);
  });

  it('lista, busca y muestra el detalle', async () => {
    // Arrange: receta creada en beforeEach
    // Act
    const [list, search, one] = [await get('/recipes'), await get('/recipes/search?query=pan'), await get(`/recipes/${recipeId}`)];
    // Assert
    expect([list.status, search.status, one.status]).toEqual([200, 200, 200]);
    expect(one.body.name).toBe('Pan casero');
  });

  it('otro usuario recibe 403 y el admin 200', async () => {
    // Arrange: receta de Ana
    // Act
    const [other, boss] = [await get(`/recipes/${recipeId}`, beto), await get(`/recipes/${recipeId}`, admin)];
    // Assert
    expect([other.status, boss.status]).toEqual([403, 200]);
  });

  it('404 si la receta no existe', async () => {
    // Arrange
    const id = IDS.missing;
    // Act
    const res = await get(`/recipes/${id}`);
    // Assert
    expect(res.status).toBe(404);
  });

  it('edita, marca favorita, deshabilita y habilita', async () => {
    // Arrange
    const url = `/recipes/${recipeId}`;
    // Act
    const edited = await send('patch', url, { name: 'Pan nuevo' });
    const favorite = await send('patch', `${url}/favorite`);
    const disabled = await send('patch', `${url}/disable`);
    const enabled = await send('patch', `${url}/enable`);
    // Assert
    expect(edited.body.name).toBe('Pan nuevo');
    expect([favorite.body.isFavorite, disabled.body.isEnabled, enabled.body.isEnabled]).toEqual([true, false, true]);
  });

  it('escala porciones', async () => {
    // Arrange
    const servings = 8;
    // Act
    const res = await get(`/recipes/${recipeId}/scale?servings=${servings}`);
    // Assert
    expect(res.body.ingredients[0].quantity).toBe(400);
  });

  it('exporta PDF', async () => {
    // Arrange: receta sin foto
    // Act
    const res = await get(`/recipes/${recipeId}/pdf`);
    // Assert
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
  });

  it('comparte y permite la lectura pública; enlace inexistente 404', async () => {
    // Arrange
    const share = await send('post', `/recipes/${recipeId}/share`).expect(201);
    // Act
    const ok = await ctx.http().get(`/api/public/recipes/${share.body.shareToken}`);
    const missing = await ctx.http().get('/api/public/recipes/no-existe');
    // Assert
    expect([ok.status, missing.status]).toEqual([200, 404]);
  });

  it.each([
    ['nombre vacío', { name: '' }],
    ['campo extra', { ownerId: IDS.other }],
    ['demasiadas fotos', { photos: Array(6).fill(aPhoto()) }],
    ['ingrediente sin nombre', { ingredients: [{ quantity: 1, measureId: IDS.measure }] }],
  ])('POST 400: %s', async (_caso, override) => {
    // Arrange
    const data = body(override);
    // Act
    const res = await send('post', '/recipes', data);
    // Assert
    expect(res.status).toBe(400);
  });

  it('JSON mal formado: 400', async () => {
    // Arrange
    const raw = '{"name":';
    // Act
    const res = await ctx.http().post('/api/recipes').set('Authorization', ana).set('Content-Type', 'application/json').send(raw);
    // Assert
    expect(res.status).toBe(400);
  });

  it.each(['', '/pdf', '/scale?servings=2'])('400 con un id que no es UUID: /recipes/abc%s', async (suffix) => {
    // Arrange
    const url = `/recipes/abc${suffix}`;
    // Act
    const res = await get(url);
    // Assert
    expect(res.status).toBe(400);
  });

  it('una categoría inexistente responde 400', async () => {
    // Arrange
    const data = body({ categoryId: IDS.missing });
    // Act
    const res = await send('post', '/recipes', data);
    // Assert
    expect(res.status).toBe(400);
  });

  it('acepta 5 fotos de casi 3 MB', async () => {
    // Arrange
    const photo = aPhoto({ base64Data: Buffer.alloc(3 * 1024 * 1024 - 10).toString('base64') });
    // Act
    const res = await send('post', '/recipes', body({ photos: Array(5).fill(photo) }));
    // Assert
    expect(res.status).toBe(201);
  });

  it('en recetas, un body de más de 21 MB responde 413 con cabeceras CORS', async () => {
    // Arrange
    const data = body({ description: 'a'.repeat(22 * 1024 * 1024) });
    // Act
    const res = await send('post', '/recipes', data).set('Origin', 'http://localhost:5173');
    // Assert
    expect(res.status).toBe(413);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('en el resto de rutas el límite es 100 KB', async () => {
    // Arrange
    const data = { email: 'ana@olea.app', password: 'a'.repeat(200 * 1024) };
    // Act
    const res = await ctx.http().post('/api/auth/login').send(data);
    // Assert
    expect(res.status).toBe(413);
  });

  it('exporta PDF con portada WEBP', async () => {
    // Arrange
    const photos = [aPhoto({ base64Data: WEBP_1X1, extension: 'webp' })];
    const created = await send('post', '/recipes', body({ photos })).expect(201);
    // Act
    const res = await get(`/recipes/${created.body.id}/pdf`);
    // Assert
    expect(res.status).toBe(200);
  });

  it.each(['', '?servings=abc', '?servings=0', '?servings=101'])('escalar con "%s" responde 400', async (query) => {
    // Arrange
    const url = `/recipes/${recipeId}/scale${query}`;
    // Act
    const res = await get(url);
    // Assert
    expect(res.status).toBe(400);
  });

  it('favoritesOnly=false no filtra por favoritas', async () => {
    // Arrange: la receta creada no es favorita
    // Act
    const res = await get('/recipes/search?favoritesOnly=false');
    // Assert
    expect(res.body.map((r: any) => r.id)).toContain(recipeId);
  });

  it('flujo de deshabilitar, listar y restaurar', async () => {
    // Arrange
    await send('patch', `/recipes/${recipeId}/disable`).expect(200);
    // Act
    const disabled = await get('/recipes/disabled');
    await send('patch', `/recipes/${recipeId}/enable`).expect(200);
    const after = await get('/recipes/disabled');
    // Assert
    expect(disabled.status).toBe(200);
    expect(disabled.body.map((r: any) => r.id)).toContain(recipeId);
    expect(after.body.map((r: any) => r.id)).not.toContain(recipeId);
  });

  it.each(['/recipes', '/recipes/search', '/recipes/disabled'])('%s valida la paginación', async (url) => {
    // Arrange
    const invalid = `${url}?limit=101`;
    // Act
    const [bad, good] = [await get(invalid), await get(`${url}?page=1&limit=1`)];
    // Assert
    expect([bad.status, good.status]).toEqual([400, 200]);
    expect(good.body.length).toBeLessThanOrEqual(1);
  });
});
