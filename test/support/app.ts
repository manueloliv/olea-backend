import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MailService } from '../../src/modules/mail/mail.service';
import { PASSWORD, resetDatabase, seedBase } from './db';

/** La app completa, con la misma configuración HTTP que usa main.ts. */
export async function createApp({ throttle = false } = {}) {
  await resetDatabase();
  if (!throttle) jest.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
  const mail = { sendPasswordResetCode: jest.fn() };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  const seed = await seedBase(app.get(DataSource));
  const http = () => request(app.getHttpServer());
  const login = async (email: string) =>
    (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200)).body;
  const bearer = async (email: string) => `Bearer ${(await login(email)).accessToken}`;
  return { app, http, seed, mail, login, bearer };
}
export type Ctx = Awaited<ReturnType<typeof createApp>>;
