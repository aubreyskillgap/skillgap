import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MailService } from 'src/modules/mail/mail.service';

export interface EmailJobData {
  to: string;
  subject: string;
  templateName: string;
  context: any;
}

@Processor('email')
export class EmailProcessor extends WorkerHost {
  constructor(private mailService: MailService) {
    super();
  }

  async process(job: Job<EmailJobData>): Promise<any> {
    const { to, subject, templateName, context } = job.data;
    
    console.log(`Processing email job ${job.id} to ${to}`);
    
    try {
      const result = await this.mailService.sendMail({
        to,
        subject,
        templateName,
        context,
      });
      
      console.log(`Email job ${job.id} completed successfully`);
      return result;
    } catch (error) {
      console.error(`Email job ${job.id} failed:`, error);
      throw error;
    }
  }
}
