import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import { appConfig } from '../../config/app.config';

export interface SendOptions {
  to: string | string[];
  subject: string;
  template?: string;
  context?: Record<string, any>;
  html?: string;
  text?: string;
  attachments?: any[];
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private resend: Resend | null = null;
  private readonly templates = new Map<string, HandlebarsTemplateDelegate>();

  constructor() {
    this.initTransporter();
    this.loadTemplates();
  }

  getConfig() {
    return {
      configured: !!(this.resend || this.transporter),
      transport: this.resend
        ? 'resend-http'
        : this.transporter
          ? 'smtp'
          : 'none',
      resendKeySet: !!appConfig.resendApiKey,
      host: appConfig.smtpHost || null,
      port: appConfig.smtpPort || null,
      user: appConfig.smtpUser || null,
      from: appConfig.emailFrom || null,
      templateCount: this.templates.size,
    };
  }

  async verifyConnection(): Promise<{ ok: boolean; error?: string }> {
    if (this.resend) {
      try {
        const res = await fetch('https://api.resend.com/domains', {
          headers: { Authorization: `Bearer ${appConfig.resendApiKey}` },
        });
        if (res.ok) {
          this.logger.log(
            'Resend HTTP API key verified (domains endpoint returned 2xx)',
          );
          return { ok: true };
        }
        const body = await res.text();
        this.logger.error(
          `Resend API verify returned ${res.status}: ${body.slice(0, 200)}`,
        );
        return {
          ok: false,
          error: `Resend API ${res.status}: ${body.slice(0, 200)}`,
        };
      } catch (err: any) {
        this.logger.error(`Resend API verify threw: ${err.message}`);
        return { ok: false, error: err.message };
      }
    }

    if (!this.transporter) {
      return {
        ok: false,
        error:
          'No transport configured (set RESEND_API_KEY or SMTP_HOST+USER+PASS)',
      };
    }

    try {
      await this.transporter.verify();
      this.logger.log(
        'SMTP verify() succeeded - credentials and connection OK',
      );
      return { ok: true };
    } catch (err: any) {
      this.logger.error(`SMTP verify() FAILED: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  private initTransporter(): void {
    if (appConfig.resendApiKey) {
      this.resend = new Resend(appConfig.resendApiKey);
      this.logger.log(
        `Resend HTTP API initialized (from=${appConfig.emailFrom}) - uses outbound HTTPS 443`,
      );
      if (appConfig.smtpHost && appConfig.smtpUser && appConfig.smtpPass) {
        this.logger.log(
          'SMTP env vars also set, but Resend HTTP API takes priority',
        );
      }
      return;
    }

    if (appConfig.smtpHost && appConfig.smtpUser && appConfig.smtpPass) {
      this.transporter = nodemailer.createTransport({
        host: appConfig.smtpHost,
        port: appConfig.smtpPort,
        secure: appConfig.smtpPort === 465,
        auth: {
          user: appConfig.smtpUser,
          pass: appConfig.smtpPass,
        },
        tls: {
          rejectUnauthorized: process.env.NODE_ENV === 'production',
        },
        disableFileAccess: true,
        disableUrlAccess: true,
      } as any);
      this.logger.log(
        `SMTP transporter initialized: ${appConfig.smtpHost}:${appConfig.smtpPort} as ${appConfig.smtpUser}, from=${appConfig.emailFrom}`,
      );
    } else {
      this.logger.error(
        'No email transport configured - set RESEND_API_KEY (recommended) or SMTP_HOST+USER+PASS. Emails will be logged only.',
      );
    }
  }

  private loadTemplates(): void {
    const templatesPath = path.join(process.cwd(), 'templates');

    if (fs.existsSync(templatesPath)) {
      const files = fs
        .readdirSync(templatesPath)
        .filter((file) => file.endsWith('.hbs'));
      for (const file of files) {
        const name = path.basename(file, '.hbs');
        const content = fs.readFileSync(path.join(templatesPath, file), 'utf8');
        this.templates.set(name, Handlebars.compile(content));
      }
    }
  }

  async send(options: SendOptions): Promise<boolean> {
    let html = options.html;
    if (options.template && this.templates.has(options.template)) {
      const compile = this.templates.get(options.template);
      html = compile?.(options.context || {});
    }

    if (!html && !options.text) {
      this.logger.error(
        `No body (html or text) for email to ${options.to}; subject=${options.subject}`,
      );
      return false;
    }

    if (!this.resend && !this.transporter) {
      this.logger.error(
        `No transport configured - cannot send email to ${options.to} (subject=${options.subject}). Body logged below.`,
      );
      this.logger.log(
        `EMAIL_BODY for ${options.to}: ${(html || options.text || '').slice(0, 500)}...`,
      );
      return false;
    }

    const fromAddress = this.formatFromAddress(appConfig.emailFrom);

    if (this.resend) {
      try {
        const to = Array.isArray(options.to) ? options.to : [options.to];
        const result = await this.resend.emails.send({
          from: fromAddress,
          to,
          subject: options.subject,
          html: html || `<p>${this.escapeHtml(options.text)}</p>`,
          text: options.text,
        });
        if ((result as any).error) {
          const errDetail = JSON.stringify((result as any).error);
          this.logger.error(
            `Resend API error sending to ${options.to}: ${errDetail}`,
          );
          this.logger.error(
            `Resend hint: verify domain "${appConfig.emailFrom.split('@')[1]}" in Resend dashboard -> Domains -> Add Domain`,
          );
          return false;
        }
        const id = (result as any).data?.id || 'unknown';
        this.logger.log(`Resend: email sent to ${options.to} (id=${id})`);
        return true;
      } catch (err: any) {
        this.logger.error(`Resend send failed: ${err.message}`);
        if (
          err.message?.includes('ENOTFOUND') ||
          err.message?.includes('ECONNREFUSED')
        ) {
          this.logger.error(
            'Resend hint: outbound HTTPS may be blocked. Ensure RESEND_API_KEY is set.',
          );
        }
        return false;
      }
    }

    if (this.transporter) {
      const mailOptions: nodemailer.SendMailOptions & {
        disableFileAccess?: boolean;
        disableUrlAccess?: boolean;
      } = {
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: html || `<p>${this.escapeHtml(options.text)}</p>`,
        text: options.text,
        attachments: options.attachments,
        disableFileAccess: true,
        disableUrlAccess: true,
      };

      try {
        await this.transporter.sendMail(mailOptions);
        this.logger.log(`SMTP: email sent to ${options.to}`);
        return true;
      } catch (error: any) {
        this.logger.error(`SMTP send failed: ${error.message}`);
        return false;
      }
    }

    return false;
  }

  private formatFromAddress(addr: string): string {
    if (!addr) return addr;
    if (addr.includes('<') && addr.includes('>')) return addr;
    return `IndNetGlobal <${addr}>`;
  }

  private escapeHtml(value?: string): string {
    return (value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private escapeAttribute(value?: string): string {
    return this.escapeHtml(value).replace(/`/g, '&#96;');
  }

  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const verifyUrl = `${frontendUrl}/verify-email?token=${token}`;
    const logoUrl = `${frontendUrl.replace(/\/+$/, '')}/brand-logo-256.png`;
    return this.send({
      to: email,
      subject: 'Verify your email - IndNetGlobal',
      template: 'verify-email',
      context: { verifyUrl, email, logoUrl },
      html: this.fallbackVerifyEmail(verifyUrl, email, logoUrl),
    });
  }

  /**
   * Sign-up code. Deliberately the only mail sent by the registration wizard
   * until the account exists, and it is tied to a single address.
   */
  async sendRegistrationOtpEmail(
    email: string,
    otp: string,
    firstName?: string,
  ): Promise<boolean> {
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal sign-up code',
      html: this.fallbackRegistrationOtp(otp, email, firstName),
    });
  }

  async sendPasswordResetEmail(email: string, otp: string): Promise<boolean> {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const resetUrl = `${frontendUrl}/verify-otp?email=${encodeURIComponent(email)}`;
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal password reset code',
      template: 'reset-password',
      context: { otp, email, resetUrl },
      html: this.fallbackResetPassword(otp, email, resetUrl),
    });
  }

  async sendInvitationEmail(
    email: string,
    token: string,
    orgName: string,
  ): Promise<boolean> {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const inviteUrl = `${frontendUrl}/register?invitation_token=${token}`;
    return this.send({
      to: email,
      subject: `Invitation to join ${orgName} - IndNetGlobal`,
      template: 'invitation',
      context: { inviteUrl, orgName, email },
      html: this.fallbackInvitation(inviteUrl, orgName, email),
    });
  }

  private fallbackVerifyEmail(
    verifyUrl: string,
    email: string,
    logoUrl: string,
  ): string {
    const safeEmail = this.escapeHtml(email);
    const safeVerifyUrl = this.escapeAttribute(verifyUrl);
    const safeLogoUrl = this.escapeAttribute(logoUrl);

    return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
<div style="text-align:center;margin:0 0 28px;">
<img src="${safeLogoUrl}" alt="IndNetGlobal" width="56" height="56" style="display:block;width:56px;height:56px;object-fit:contain;margin:0 auto 10px;" />
<strong style="display:block;color:#111827;font-size:22px;">IndNetGlobal</strong>
<span style="display:block;color:#6b7280;font-size:14px;margin-top:4px;">India's Trusted B2B Platform</span>
</div>
<h2 style="color:#1f2937;">Verify your email</h2>
<p>Hi,</p>
<p>Please confirm your email address <strong>${safeEmail}</strong> by clicking the button below:</p>
<p style="margin:30px 0;"><a href="${safeVerifyUrl}" style="background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">Verify Email</a></p>
<p>Or copy and paste this URL into your browser:</p>
<p style="word-break:break-all;color:#6b7280;">${safeVerifyUrl}</p>
<p>This link expires in 24 hours.</p>
<hr style="border:none;border-top:1px solid #e5e7eb;margin:30px 0;"/>
<p style="color:#9ca3af;font-size:12px;">If you didn't create an account on IndNetGlobal, please ignore this email.</p>
</body></html>`;
  }

  private fallbackRegistrationOtp(
    otp: string,
    email: string,
    firstName?: string,
  ): string {
    const safeOtp = this.escapeHtml(otp);
    const safeEmail = this.escapeHtml(email);
    const safeName = this.escapeHtml((firstName || '').trim());

    return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
<h2 style="color:#1f2937;">Confirm your email</h2>
<p>${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p>Use the 6-digit code below to continue creating your IndNetGlobal account for <strong>${safeEmail}</strong>.</p>
<div style="background:#f3f4f6;border:1px dashed #9ca3af;border-radius:8px;padding:20px;margin:24px 0;text-align:center;">
  <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:6px;color:#1f2937;">${safeOtp}</span>
</div>
<p>This code expires in <strong>10 minutes</strong> and works only for this email address.</p>
<hr style="border:none;border-top:1px solid #e5e7eb;margin:30px 0;"/>
<p style="color:#9ca3af;font-size:12px;">If you didn't try to create an account on IndNetGlobal, you can safely ignore this email. No account will be created without this code.</p>
</body></html>`;
  }

  private fallbackResetPassword(
    otp: string,
    email: string,
    resetUrl: string,
  ): string {
    const safeOtp = this.escapeHtml(otp);
    const safeEmail = this.escapeHtml(email);
    const safeResetUrl = this.escapeAttribute(resetUrl);

    return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
<h2 style="color:#1f2937;">Your password reset code</h2>
<p>Hi,</p>
<p>We received a request to reset the password for the account associated with <strong>${safeEmail}</strong>.</p>
<p>Enter the 6-digit code below on the verification page to continue:</p>
<div style="background:#f3f4f6;border:1px dashed #9ca3af;border-radius:8px;padding:20px;margin:24px 0;text-align:center;">
  <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:6px;color:#1f2937;">${safeOtp}</span>
</div>
<p>This code expires in <strong>10 minutes</strong>.</p>
<p>Or click the link below to enter the code:</p>
<p style="margin:20px 0;"><a href="${safeResetUrl}" style="background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">Enter Reset Code</a></p>
<p style="word-break:break-all;color:#6b7280;">${safeResetUrl}</p>
<hr style="border:none;border-top:1px solid #e5e7eb;margin:30px 0;"/>
<p style="color:#9ca3af;font-size:12px;">If you didn't request a password reset, please ignore this email. Your password will remain unchanged.</p>
</body></html>`;
  }

  private fallbackInvitation(
    inviteUrl: string,
    orgName: string,
    email: string,
  ): string {
    const safeInviteUrl = this.escapeAttribute(inviteUrl);
    const safeOrgName = this.escapeHtml(orgName);
    const safeEmail = this.escapeHtml(email);

    return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
<h2 style="color:#1f2937;">You're invited to join ${safeOrgName}</h2>
<p>Hi,</p>
<p><strong>${safeOrgName}</strong> has invited you (<strong>${safeEmail}</strong>) to join IndNetGlobal.</p>
<p style="margin:30px 0;"><a href="${safeInviteUrl}" style="background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">Accept Invitation</a></p>
<p>Or copy and paste this URL into your browser:</p>
<p style="word-break:break-all;color:#6b7280;">${safeInviteUrl}</p>
<p>This link expires in 7 days.</p>
</body></html>`;
  }

  async sendWelcomeEmail(email: string, name: string): Promise<boolean> {
    const loginUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/login`;
    return this.send({
      to: email,
      subject: 'Welcome to IndNetGlobal',
      template: 'welcome',
      context: { name, loginUrl },
    });
  }

  async send2FACode(email: string, code: string): Promise<boolean> {
    const safeCode = this.escapeHtml(code);
    return this.send({
      to: email,
      subject: 'Your 2FA Code - IndNetGlobal',
      html: `<p>Your 2FA code is: <strong>${safeCode}</strong></p><p>This code will expire in 10 minutes.</p>`,
    });
  }

  async sendNotificationEmail(
    email: string,
    subject: string,
    message: string,
  ): Promise<boolean> {
    const safeMessage = this.escapeHtml(message).replace(/\r?\n/g, '<br />');
    return this.send({
      to: email,
      subject,
      html: `<p>${safeMessage}</p>`,
    });
  }

  private renderLifecycleEmailShell(
    title: string,
    bodyHtml: string,
    footerNote: string,
  ): string {
    return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;background:#f8fafc;">
<div style="background:#ffffff;border:1px solid #dbe4ef;border-radius:12px;padding:28px;">
<div style="margin:0 0 20px;padding-bottom:16px;border-bottom:1px solid #e2e8f0;">
<strong style="font-size:18px;color:#1d4ed8;">IndNetGlobal</strong>
<span style="display:block;font-size:12px;color:#64748b;margin-top:2px;">Account Security & Lifecycle</span>
</div>
<h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">${this.escapeHtml(title)}</h2>
${bodyHtml}
<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;"/>
<p style="color:#64748b;font-size:12px;line-height:1.5;margin:0;">${this.escapeHtml(footerNote)}</p>
</div></body></html>`;
  }

  async sendAccountDeletionOtpEmail(
    email: string,
    otp: string,
    firstName?: string,
  ): Promise<boolean> {
    const safeOtp = this.escapeHtml(otp);
    const safeEmail = this.escapeHtml(email);
    const safeName = this.escapeHtml((firstName || '').trim());
    const html = this.renderLifecycleEmailShell(
      'Verify your account deletion request',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">We received a request to deactivate and schedule deletion for <strong>${safeEmail}</strong>. Enter the 6-digit verification code below in your Settings page to confirm you are the account owner:</p>
<div style="background:#fff1f2;border:1px dashed #fb7185;border-radius:8px;padding:18px;margin:20px 0;text-align:center;">
  <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#9f1239;">${safeOtp}</span>
</div>
<p style="font-size:13px;line-height:1.6;color:#475569;">This code expires in <strong>10 minutes</strong>. Once confirmed, your account will be deactivated immediately for <strong>30 days</strong>. You can reactivate anytime during those 30 days by signing in and verifying an OTP. After 30 days, deletion is applied, and your data is retained for <strong>180 days</strong> so customer support can still help restore your account before permanent removal.</p>`,
      'If you did not request account deletion, ignore this email and consider changing your password immediately. Your account remains active.',
    );
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal account deletion verification code',
      html,
      text: `Your IndNetGlobal account deletion OTP is ${otp}. It expires in 10 minutes. Ignore this email if you did not request deletion.`,
    });
  }

  async sendAccountDeactivatedEmail(
    email: string,
    scheduledDeletionAt: Date,
    permanentPurgeAt: Date,
    firstName?: string,
  ): Promise<boolean> {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const loginUrl = this.escapeAttribute(`${frontendUrl}/login`);
    const supportUrl = this.escapeAttribute(`${frontendUrl}/contact`);
    const safeName = this.escapeHtml((firstName || '').trim());
    const deleteDate = this.escapeHtml(scheduledDeletionAt.toDateString());
    const purgeDate = this.escapeHtml(permanentPurgeAt.toDateString());
    const html = this.renderLifecycleEmailShell(
      'Your account is now deactivated',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">Your IndNetGlobal account has been deactivated and all active sessions and API keys have been revoked. Account access is now blocked.</p>
<div style="background:#f8fafc;border:1px solid #dbe4ef;border-radius:8px;padding:16px;margin:18px 0;font-size:13px;line-height:1.7;">
  <div><strong>30-day self-service reactivation until:</strong> ${deleteDate}</div>
  <div><strong>180-day support recovery data retained until:</strong> ${purgeDate}</div>
</div>
<p style="font-size:14px;line-height:1.6;">To reactivate before <strong>${deleteDate}</strong>, sign in and verify a one-time code:</p>
<p style="margin:18px 0;"><a href="${loginUrl}" style="background:#2563eb;color:#ffffff;padding:11px 22px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold;font-size:14px;">Reactivate Account</a></p>
<p style="font-size:13px;color:#475569;line-height:1.6;">If you miss the 30-day window, deletion will be applied automatically, but your data will stay safely retained until <strong>${purgeDate}</strong>. Contact <a href="${supportUrl}" style="color:#2563eb;">Customer Support</a> to request recovery before that date.</p>`,
      'After the 180-day retention window ends, your personal account data will be permanently purged from our database.',
    );
    return this.send({
      to: email,
      subject: 'IndNetGlobal account deactivated — reactivation details',
      html,
      text: `Your IndNetGlobal account is deactivated. Reactivate before ${scheduledDeletionAt.toDateString()} at ${frontendUrl}/login. After 30 days, deletion is applied; data is retained until ${permanentPurgeAt.toDateString()} for support recovery via ${frontendUrl}/contact.`,
    });
  }

  async sendAccountReactivationOtpEmail(
    email: string,
    otp: string,
    firstName?: string,
  ): Promise<boolean> {
    const safeOtp = this.escapeHtml(otp);
    const safeName = this.escapeHtml((firstName || '').trim());
    const html = this.renderLifecycleEmailShell(
      'Verify your account reactivation',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">Enter this 6-digit verification code to reactivate your IndNetGlobal account and cancel the pending deletion request:</p>
<div style="background:#eff6ff;border:1px dashed #60a5fa;border-radius:8px;padding:18px;margin:20px 0;text-align:center;">
  <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#1d4ed8;">${safeOtp}</span>
</div>
<p style="font-size:13px;color:#475569;">This code expires in <strong>10 minutes</strong>.</p>`,
      'If you did not try to reactivate your account, ignore this email. Your account will stay deactivated.',
    );
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal account reactivation code',
      html,
      text: `Your IndNetGlobal account reactivation OTP is ${otp}. It expires in 10 minutes.`,
    });
  }

  async sendAccountReactivatedEmail(
    email: string,
    firstName?: string,
  ): Promise<boolean> {
    const safeName = this.escapeHtml((firstName || '').trim());
    const html = this.renderLifecycleEmailShell(
      'Welcome back — account reactivated',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">Your IndNetGlobal account has been reactivated and your scheduled deletion request has been cancelled. You now have full access to your workspace again.</p>`,
      'If you did not reactivate this account, please reset your password and contact Customer Support immediately.',
    );
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal account has been reactivated',
      html,
      text: 'Your IndNetGlobal account has been reactivated and the scheduled deletion request has been cancelled.',
    });
  }

  async sendAccountDeletionAppliedEmail(
    email: string,
    permanentPurgeAt: Date,
    firstName?: string,
  ): Promise<boolean> {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const supportUrl = this.escapeAttribute(`${frontendUrl}/contact`);
    const safeName = this.escapeHtml((firstName || '').trim());
    const purgeDate = this.escapeHtml(permanentPurgeAt.toDateString());
    const html = this.renderLifecycleEmailShell(
      'Account deletion applied (180-day recovery window)',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">The 30-day deactivation period has ended without reactivation, so deletion has been applied to your IndNetGlobal account. Self-service sign-in and reactivation are now disabled.</p>
<p style="font-size:14px;line-height:1.6;">For your protection, your data will remain safely retained until <strong>${purgeDate}</strong> (180 days). If you change your mind before that date, please <a href="${supportUrl}" style="color:#2563eb;">contact Customer Support</a> to request account restoration.</p>`,
      'After the 180-day retention window ends, your personal account data will be permanently deleted from our database.',
    );
    return this.send({
      to: email,
      subject: 'Account deletion applied — 180-day recovery notice',
      html,
      text: `Deletion has been applied to your IndNetGlobal account after 30 days. Your data is retained until ${permanentPurgeAt.toDateString()} for Customer Support recovery (${frontendUrl}/contact).`,
    });
  }

  async sendAccountRestoredBySupportEmail(
    email: string,
    firstName?: string,
  ): Promise<boolean> {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const loginUrl = this.escapeAttribute(`${frontendUrl}/login`);
    const safeName = this.escapeHtml((firstName || '').trim());
    const html = this.renderLifecycleEmailShell(
      'Your account has been restored by Customer Support',
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">IndNetGlobal Customer Support has restored your account and cancelled the pending deletion. You can sign in now with your existing credentials.</p>
<p style="margin:18px 0;"><a href="${loginUrl}" style="background:#2563eb;color:#ffffff;padding:11px 22px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold;font-size:14px;">Sign In to IndNetGlobal</a></p>`,
      'If you did not request account restoration, please contact Customer Support immediately.',
    );
    return this.send({
      to: email,
      subject: 'Your IndNetGlobal account has been restored',
      html,
      text: `IndNetGlobal Customer Support has restored your account. You can sign in at ${frontendUrl}/login.`,
    });
  }

  async sendAccountGraceEndingReminderEmail(
    email: string,
    scheduledDeletionAt: Date,
    permanentPurgeAt: Date,
    daysLeft: number,
    firstName?: string,
  ): Promise<boolean> {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const loginUrl = this.escapeAttribute(`${frontendUrl}/login`);
    const safeName = this.escapeHtml((firstName || '').trim());
    const deleteDate = this.escapeHtml(scheduledDeletionAt.toDateString());
    const purgeDate = this.escapeHtml(permanentPurgeAt.toDateString());
    const html = this.renderLifecycleEmailShell(
      `Reminder: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left to reactivate your account`,
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">Your deactivated IndNetGlobal account is scheduled to have deletion applied on <strong>${deleteDate}</strong>.</p>
<p style="font-size:14px;line-height:1.6;">If you want to keep your account active without contacting support, sign in and verify a 6-digit OTP before that date:</p>
<p style="margin:18px 0;"><a href="${loginUrl}" style="background:#2563eb;color:#ffffff;padding:11px 22px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold;font-size:14px;">Reactivate My Account</a></p>
<p style="font-size:13px;color:#475569;line-height:1.6;">If you do not reactivate, deletion will apply automatically and your data will remain retained until <strong>${purgeDate}</strong> for Customer Support recovery.</p>`,
      'No action is needed if you still want your account to be deleted.',
    );
    return this.send({
      to: email,
      subject: `Reminder: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left to reactivate your IndNetGlobal account`,
      html,
      text: `Your deactivated IndNetGlobal account deletion applies on ${scheduledDeletionAt.toDateString()}. Reactivate before then at ${frontendUrl}/login. Data remains retained until ${permanentPurgeAt.toDateString()}.`,
    });
  }

  async sendAccountPurgeReminderEmail(
    email: string,
    permanentPurgeAt: Date,
    daysLeft: number,
    firstName?: string,
  ): Promise<boolean> {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const supportUrl = this.escapeAttribute(`${frontendUrl}/contact`);
    const safeName = this.escapeHtml((firstName || '').trim());
    const purgeDate = this.escapeHtml(permanentPurgeAt.toDateString());
    const html = this.renderLifecycleEmailShell(
      `Final notice: data purge in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
      `<p style="font-size:14px;line-height:1.6;">${safeName ? `Hi ${safeName},` : 'Hi,'}</p>
<p style="font-size:14px;line-height:1.6;">The 180-day retention period for your deleted IndNetGlobal account ends on <strong>${purgeDate}</strong>. After that date, your personal account data will be permanently removed from our database and cannot be recovered.</p>
<p style="font-size:14px;line-height:1.6;">If you would like to recover your account before permanent purge, please <a href="${supportUrl}" style="color:#2563eb;font-weight:bold;">contact Customer Support</a> immediately.</p>`,
      'No action is required if you wish for your data to be permanently deleted.',
    );
    return this.send({
      to: email,
      subject: `Final notice: IndNetGlobal data purge in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
      html,
      text: `Your deleted IndNetGlobal account data will be permanently purged on ${permanentPurgeAt.toDateString()}. Contact Customer Support (${frontendUrl}/contact) before that date to recover it.`,
    });
  }
}
