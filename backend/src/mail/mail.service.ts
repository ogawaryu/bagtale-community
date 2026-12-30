import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type Mail = { to: string; subject: string; html: string; text: string };

const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Bagtale <no-reply@example.com>';

/**
 * Sends e-mail through Resend (RESEND_API_KEY, MAIL_FROM). Without a key (development, tests) it
 * only logs the message, links included, so the flows can be followed from the console.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly apiKey: string | undefined;
  private readonly from: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('RESEND_API_KEY') || undefined;
    this.from = config.get<string>('MAIL_FROM') || DEFAULT_FROM;
  }

  async send(mail: Mail): Promise<void> {
    if (!this.apiKey) {
      this.logger.log(
        `E-mail to ${mail.to} (not sent, no RESEND_API_KEY): ${mail.subject}\n${mail.text}`,
      );
      return;
    }
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.from, ...mail, to: [mail.to] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(
        `Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
      );
  }
}
