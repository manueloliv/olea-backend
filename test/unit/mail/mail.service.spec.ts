import { Logger } from '@nestjs/common';
import { MailService } from '../../../src/modules/mail/mail.service';

describe('MailService', () => {
  let service: MailService;
  let sendMail: jest.SpyInstance;

  beforeEach(() => {
    service = new MailService();
    sendMail = jest.spyOn((service as any).transporter, 'sendMail');
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it.each([
    ['587', false],
    ['465', true],
  ])('con MAIL_PORT=%s usa secure=%s', (port, secure) => {
    // Arrange
    const previous = process.env.MAIL_PORT;
    process.env.MAIL_PORT = port;
    // Act
    const options = (new MailService() as any).transporter.options;
    process.env.MAIL_PORT = previous ?? '587';
    // Assert
    expect(options).toMatchObject({ port: Number(port), secure });
  });

  it('envía el código al destinatario indicando la vigencia', async () => {
    // Arrange
    sendMail.mockResolvedValue({});
    // Act
    await service.sendPasswordResetCode('ana@olea.app', '123456');
    // Assert
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('ana@olea.app');
    expect(mail.text).toContain('123456');
    expect(mail.text).toContain('10 minutos');
  });

  it('relanza el error del proveedor SMTP', async () => {
    // Arrange
    sendMail.mockRejectedValue(new Error('timeout'));
    // Act
    const act = service.sendPasswordResetCode('ana@olea.app', '123456');
    // Assert
    await expect(act).rejects.toThrow('timeout');
  });
});
