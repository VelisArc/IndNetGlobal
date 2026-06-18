import { Injectable, Logger } from '@nestjs/common';
import { appConfig } from '../../config/app.config';

@Injectable()
export class SMSService {
  private readonly logger = new Logger(SMSService.name);
  private enabled: boolean;

  constructor() {
    this.enabled = !!(
      appConfig.twilioSid &&
      appConfig.twilioToken &&
      appConfig.twilioFrom
    );
  }

  async sendSms(
    to: string,
    message: string,
  ): Promise<{ success: boolean; sid?: string }> {
    if (!this.enabled) {
      this.logger.log(`SMS to ${to}: ${message}`);
      return { success: true };
    }

    try {
      const client = require('twilio')(
        appConfig.twilioSid,
        appConfig.twilioToken,
      );
      const result = await client.messages.create({
        body: message,
        from: appConfig.twilioFrom,
        to,
      });

      this.logger.log(`SMS sent to ${to}, sid: ${result.sid}`);
      return { success: true, sid: result.sid };
    } catch (error) {
      this.logger.error(`Failed to send SMS: ${error.message}`);
      return { success: false };
    }
  }

  async sendOTP(phone: string, code: string): Promise<{ success: boolean }> {
    return this.sendSms(
      phone,
      `Your IndNetGlobal verification code: ${code}. Valid for 10 minutes.`,
    );
  }

  async sendNotification(
    phone: string,
    message: string,
  ): Promise<{ success: boolean }> {
    return this.sendSms(phone, message);
  }
}
