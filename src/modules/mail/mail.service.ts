import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly port = Number(process.env.MAIL_PORT ?? 587);
  private transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: this.port,
    // El puerto 465 usa TLS desde el inicio; 587 lo activa después (STARTTLS).
    secure: this.port === 465,
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASSWORD,
    },
  });

  async sendPasswordResetCode(to: string, code: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to,
        subject: 'Tu código para recuperar tu contraseña — OLEA',
        text: `Tu código de verificación es ${code}. Vence en ${process.env.PASSWORD_RESET_CODE_TTL_MINUTES ?? 10} minutos.`,
        html: `<p>Tu código de verificación es <b>${code}</b>.</p><p>Vence en ${process.env.PASSWORD_RESET_CODE_TTL_MINUTES ?? 10} minutos.</p>`,
      });
    } catch (err) {
      this.logger.error(`No se pudo enviar el correo de recuperación a ${to}`, err as Error);
      throw err;
    }
  }
}
