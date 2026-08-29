import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

export interface SendMailOptions {
  to: string;
  subject: string;
  templateName: string;
  context: any;
}

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;

  constructor(
    private config: ConfigService,
    @InjectQueue('email') private emailQueue: Queue,
  ) {
    const mailPort = this.config.get<number>('MAIL_PORT') || 2525;
    this.transporter = nodemailer.createTransport({
      host: this.config.get<string>('MAIL_HOST') || 'sandbox.smtp.mailtrap.io',
      port: mailPort,
      secure: Number(mailPort) === 465, // Port 465 is implicit SSL
      auth: {
        user: this.config.get<string>('MAIL_USER') || '0782226e762f5f',
        pass: this.config.get<string>('MAIL_PASS') || 'b17d76a8370e24',
      },
    });

    // Register Handlebars helper for current year
    handlebars.registerHelper('currentYear', () => new Date().getFullYear());
  }

  /**
   * Queue an email for background processing
   */
  async queueMail(options: SendMailOptions) {
    const job = await this.emailQueue.add('send-email', options, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
    });
    return { jobId: job.id, message: 'Email queued successfully' };
  }

  /**
   * Send email directly (used by processor or for immediate send)
   */
  async sendMail(options: SendMailOptions) {
    try {
      const templatePath = path.join(__dirname, 'templates', `${options.templateName}.hbs`);
      
      if (!fs.existsSync(templatePath)) {
        throw new Error(`Template ${options.templateName} not found at ${templatePath}`);
      }

      const templateSource = fs.readFileSync(templatePath, 'utf8');
      const template = handlebars.compile(templateSource);
      const html = template(options.context);

      const mailOptions = {
        from: this.config.get<string>('MAIL_FROM') || 'no-reply@skillgap.com',
        to: options.to,
        subject: options.subject,
        html,
      };

      const info = await this.transporter.sendMail(mailOptions);
      return info;
    } catch (error) {
      console.error('Error sending mail:', error);
      throw new InternalServerErrorException('Failed to send email');
    }
  }
}
