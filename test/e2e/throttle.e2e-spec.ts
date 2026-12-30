import { createApp, Ctx } from '../support/app';

describe('E2E Límite de peticiones', () => {
  let ctx: Ctx;
  beforeAll(async () => { ctx = await createApp({ throttle: true }); });
  afterAll(async () => { await ctx?.app.close(); });

  it.each([
    ['register', 5],
    ['forgot-password', 3],
    ['reset-password', 5],
    ['login', 5],
  ])('%s bloquea después de %s intentos por minuto', async (route, limit) => {
    // Arrange: body vacío, también cuenta como intento
    const statuses: number[] = [];
    // Act
    for (let i = 0; i <= limit; i++) {
      statuses.push((await ctx.http().post(`/api/auth/${route}`).send({})).status);
    }
    // Assert
    expect(statuses.slice(0, limit)).not.toContain(429);
    expect(statuses[limit]).toBe(429);
  });
});
