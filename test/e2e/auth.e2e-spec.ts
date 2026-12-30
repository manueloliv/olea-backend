import { createApp, Ctx } from '../support/app';
import { PASSWORD } from '../support/db';

describe('E2E Auth', () => {
  let ctx: Ctx;
  beforeAll(async () => { ctx = await createApp(); });
  afterAll(async () => { await ctx?.app.close(); });

  it('registro 201 y el token abre una ruta protegida', async () => {
    // Arrange
    const body = { email: 'nuevo@olea.app', password: PASSWORD };
    // Act
    const res = await ctx.http().post('/api/auth/register').send(body).expect(201);
    // Assert
    await ctx.http().get('/api/recipes').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
  });

  it.each([
    ['register', { email: 'malo', password: PASSWORD }, 400],
    ['register', { email: 'ana@olea.app', password: PASSWORD }, 409],
    ['register', { email: 'x@olea.app', password: PASSWORD, role: 'admin' }, 400],
    ['login', { email: 'ana@olea.app', password: 'Incorrecta1' }, 401],
    ['login', { email: 'nadie@olea.app', password: PASSWORD }, 401],
    ['refresh', { refreshToken: 'basura' }, 401],
    ['forgot-password', { email: 'nadie@olea.app' }, 204],
    ['reset-password', { email: 'ana@olea.app', code: '000000', newPassword: PASSWORD, confirmPassword: PASSWORD }, 400],
  ])('POST /auth/%s (%#) responde %s', async (route, body, status) => {
    // Arrange: datos de la tabla
    // Act
    const res = await ctx.http().post(`/api/auth/${route}`).send(body as object);
    // Assert
    expect(res.status).toBe(status);
  });

  it('refresh y logout responden correctamente', async () => {
    // Arrange
    const session = await ctx.login('beto@olea.app');
    // Act
    const refreshed = await ctx.http().post('/api/auth/refresh').send({ refreshToken: session.refreshToken });
    const logout = await ctx.http().post('/api/auth/logout')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .send({ refreshToken: refreshed.body.refreshToken });
    // Assert
    expect([refreshed.status, logout.status]).toEqual([200, 204]);
  });

  it('forgot-password responde 204 aunque falle el correo', async () => {
    // Arrange
    ctx.mail.sendPasswordResetCode.mockRejectedValueOnce(new Error('SMTP'));
    // Act
    const res = await ctx.http().post('/api/auth/forgot-password').send({ email: 'ana@olea.app' });
    // Assert
    expect(res.status).toBe(204);
    expect(ctx.mail.sendPasswordResetCode).toHaveBeenCalled();
  });

  it('logout sin access token: 401', async () => {
    // Arrange
    const body = { refreshToken: 'x' };
    // Act
    const res = await ctx.http().post('/api/auth/logout').send(body);
    // Assert
    expect(res.status).toBe(401);
  });

  it('logout cierra esa sesión y deja viva la otra', async () => {
    // Arrange
    const phone = await ctx.login('ana@olea.app');
    const laptop = await ctx.login('ana@olea.app');
    await ctx.http().post('/api/auth/logout').set('Authorization', `Bearer ${phone.accessToken}`)
      .send({ refreshToken: phone.refreshToken }).expect(204);
    // Act
    const closed = await ctx.http().post('/api/auth/refresh').send({ refreshToken: phone.refreshToken });
    const alive = await ctx.http().post('/api/auth/refresh').send({ refreshToken: laptop.refreshToken });
    // Assert
    expect([closed.status, alive.status]).toEqual([401, 200]);
  });
});
