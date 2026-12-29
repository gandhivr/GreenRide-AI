import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

type OutgoingMail = { from: string; to: string; subject: string; html: string };

const escapeHtml = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
interface Mailer {
  sendMail(mail: OutgoingMail): Promise<unknown>;
}

/** Brevo transactional email endpoint (HTTPS, port 443). */
export const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_TIMEOUT_MS = 15_000;

/** "GreenRide AI <greenrideai@gmail.com>" -> { name, email }; a bare address -> { email }. */
export function parseSender(from: string): { name?: string; email: string } {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<\s*([^>\s]+)\s*>\s*$/);
  if (!match) return { email: from.trim() };
  const name = match[1].trim();
  return name ? { name, email: match[2] } : { email: match[2] };
}

/**
 * Sends through Brevo's HTTPS API. Render's free plan blocks outbound SMTP (25/465/587), so on
 * the live server SMTP can never deliver; an HTTPS API can. The sender address in SMTP_FROM must
 * be a verified sender in the Brevo account.
 */
export function createBrevoMailer(apiKey: string): Mailer {
  return {
    async sendMail({ from, to, subject, html }) {
      const res = await fetch(BREVO_SEND_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey },
        body: JSON.stringify({ sender: parseSender(from), to: [{ email: to }], subject, htmlContent: html }),
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        throw new Error(`Brevo rejected the email (HTTP ${res.status})${detail ? `: ${detail}` : ''}`);
      }
      return res.json().catch(() => ({}));
    },
  };
}

/**
 * Base URL for links inside emails. CLIENT_URL when configured; otherwise the live app in
 * production (env.CLIENT_URL's default is a localhost URL, useless in a real inbox).
 */
export function appBaseUrl(): string {
  const configured = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? 'https://greenride-ai.vercel.app' : 'http://localhost:8080';
}

/** SOS_EMAIL_SINK sandbox capture (tests and demos read it; nothing here is ever sent). */
export const sosEmailSink: Array<{ to: string; subject: string; at: Date }> = [];

export class EmailService {
  /** Brevo when BREVO_API_KEY is set, otherwise SMTP (local dev / paid hosts), otherwise null. */
  private static getTransporter(): Mailer | null {
    const brevoKey = (process.env.BREVO_API_KEY || '').trim();
    if (brevoKey) {
      return createBrevoMailer(brevoKey);
    }

    const smtpUser = process.env.SMTP_USER !== undefined ? process.env.SMTP_USER : env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS !== undefined ? process.env.SMTP_PASS : env.SMTP_PASS;

    if (!smtpUser || !smtpPass) {
      return null;
    }

    return nodemailer.createTransport({
      host: process.env.SMTP_HOST || env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || env.SMTP_PORT),
      secure: Number(process.env.SMTP_PORT || env.SMTP_PORT) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      // Fail in seconds, not the 2-minute default, when a host blocks SMTP.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  /**
   * Send 6-digit OTP via Email
   */
  static async sendOtpEmail(toEmail: string, otp: string): Promise<boolean> {
    const transporter = this.getTransporter();

    if (!transporter) {
      if (process.env.NODE_ENV !== 'production') {
        logger.info(`[EMAIL SIMULATION] To: ${toEmail} | OTP Code: ${otp}`);
        return true;
      }
      logger.error(`❌ SMTP transport unavailable in production environment.`);
      return false;
    }

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 500px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 16px; overflow: hidden; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 24px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">GreenRide AI</h1>
          <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">Campus Eco-Friendly Rides</p>
        </div>
        <div style="padding: 32px 24px; text-align: center;">
          <h2 style="margin-top: 0; color: #111827; font-size: 20px;">Verify Your Email Address</h2>
          <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">Thank you for registering with GreenRide AI. Please use the 6-digit verification code below to complete your registration:</p>
          
          <div style="margin: 28px 0; background-color: #f0fdf4; border: 2px dashed #10b981; border-radius: 12px; padding: 18px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #047857; font-family: monospace;">${otp}</span>
          </div>

          <p style="color: #6b7280; font-size: 12px; margin-bottom: 0;">This code expires in <strong>10 minutes</strong>. If you did not request this code, please ignore this email.</p>
        </div>
        <div style="background-color: #f9fafb; padding: 16px; text-align: center; border-top: 1px solid #f3f4f6; color: #9ca3af; font-size: 12px;">
          &copy; ${new Date().getFullYear()} GreenRide AI. All rights reserved.
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: toEmail,
        subject: `[GreenRide AI] Your 6-Digit Verification Code`,
        html: htmlContent,
      });

      logger.info(`📧 Verification code email successfully delivered to ${toEmail}`);
      return true;
    } catch (error) {
      logger.error(`❌ Failed to deliver verification code email to ${toEmail}: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Send Student Verification Approval Email
   */
  static async sendApprovalEmail(
    toEmail: string,
    studentName: string,
    universityName: string = 'LJ University'
  ): Promise<boolean> {
    const transporter = this.getTransporter();

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 550px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 16px; overflow: hidden; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 28px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">GreenRide AI</h1>
          <p style="margin: 6px 0 0 0; font-size: 15px; opacity: 0.95;">Campus Student Verification Successful 🎉</p>
        </div>
        <div style="padding: 32px 24px; text-align: center;">
          <div style="width: 56px; height: 56px; background-color: #dcfce7; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; margin: 0 auto 20px auto; color: #16a34a; font-size: 28px; font-weight: bold;">
            ✓
          </div>
          <h2 style="margin-top: 0; color: #111827; font-size: 22px; font-weight: 700;">Account Approved!</h2>
          <p style="color: #374151; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
            Hello <strong>${escapeHtml(studentName)}</strong>,<br/>
            Great news! Your student ID card and registration details have been <strong>verified and approved</strong> by the <strong>${escapeHtml(universityName)}</strong> campus administrator.
          </p>

          <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; text-align: left; margin-bottom: 28px;">
            <h4 style="margin: 0 0 8px 0; color: #166534; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 700;">Unlocked Campus Access:</h4>
            <ul style="margin: 0; padding-left: 20px; color: #15803d; font-size: 14px; line-height: 1.8;">
              <li>Book Eco-Friendly EV Campus Rides</li>
              <li>Earn Green Badges & Carbon Score Points</li>
              <li>Real-time Shuttle Tracking & Community Rides</li>
            </ul>
          </div>

          <a href="${appBaseUrl()}/student/dashboard" style="display: inline-block; background-color: #10b981; color: white; padding: 14px 32px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px;">
            Access Student Dashboard →
          </a>
        </div>
        <div style="background-color: #f9fafb; padding: 16px; text-align: center; border-top: 1px solid #f3f4f6; color: #9ca3af; font-size: 12px;">
          &copy; ${new Date().getFullYear()} GreenRide AI • ${escapeHtml(universityName)} Campus Mobility
        </div>
      </div>
    `;

    if (!transporter) {
      logger.info(`[APPROVAL EMAIL SIMULATION] To: ${toEmail} | Student: ${studentName} | Status: Approved 🎉`);
      logger.info(`💡 Note: User ${studentName} (${toEmail}) is now fully verified to access the web application!`);
      return false;
    }

    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: toEmail,
        subject: `[GreenRide AI] Verification Approved! Welcome to GreenRide, ${studentName} 🎉`,
        html: htmlContent,
      });

      logger.info(`📧 Real Approval Email successfully sent to ${toEmail}`);
      return true;
    } catch (error) {
      logger.error(`❌ Failed to send approval email to ${toEmail}: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Send Student Verification Rejection Email
   */
  static async sendRejectionEmail(
    toEmail: string,
    studentName: string,
    reason: string = 'ID document could not be verified'
  ): Promise<boolean> {
    const transporter = this.getTransporter();

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 550px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 16px; overflow: hidden; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 24px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 800;">GreenRide AI</h1>
          <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">Student Verification Status Update</p>
        </div>
        <div style="padding: 32px 24px; text-align: center;">
          <h2 style="margin-top: 0; color: #111827; font-size: 20px;">Verification Action Required</h2>
          <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">
            Hello <strong>${escapeHtml(studentName)}</strong>,<br/>
            Your student ID card verification request was reviewed by the campus administrator. Unfortunately, it could not be approved at this time.
          </p>

          <div style="margin: 20px 0; background-color: #fef2f2; border: 1px solid #fca5a5; border-radius: 12px; padding: 16px; text-align: left;">
            <strong style="color: #991b1b; font-size: 13px;">Reason for Rejection:</strong>
            <p style="margin: 4px 0 0 0; color: #b91c1c; font-size: 14px;">${escapeHtml(reason)}</p>
          </div>

          <a href="${appBaseUrl()}/student/id-upload" style="display: inline-block; background-color: #ef4444; color: white; padding: 12px 28px; border-radius: 8px; font-weight: 600; text-decoration: none; font-size: 14px;">
            Re-upload Student ID →
          </a>
        </div>
      </div>
    `;

    if (!transporter) {
      logger.info(`[REJECTION EMAIL SIMULATION] To: ${toEmail} | Student: ${studentName} | Reason: ${reason}`);
      return false;
    }

    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: toEmail,
        subject: `[GreenRide AI] Update on Your Student Verification Status`,
        html: htmlContent,
      });

      logger.info(`📧 Rejection Email sent to ${toEmail}`);
      return true;
    } catch (error) {
      logger.error(`❌ Failed to send rejection email to ${toEmail}: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Send Sanitized Emergency SOS Alert Email
   */
  /**
   * SOS alert email. Returns what actually happened (N14): 'accepted' only when a mail provider
   * accepted it (with its message id), 'simulated' when no provider is configured or the
   * SOS_EMAIL_SINK sandbox is on (nothing leaves the server), 'failed' with the provider's error.
   */
  static async sendEmergencyAlert(
    toEmail: string,
    actorName: string,
    actorRole: string,
    rideId: string | null,
    emergencyType: string
  ): Promise<{ status: 'simulated' | 'accepted' | 'failed'; messageId?: string; error?: string }> {
    const esc = (v: unknown) =>
      String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    actorName = esc(actorName);
    actorRole = esc(actorRole);
    emergencyType = esc(emergencyType);
    const rideLabel = rideId ? esc(rideId) : 'None (standalone SOS, not on a ride)';
    const subject = rideId ? `[CRITICAL] Emergency SOS Alert on Ride ${rideId}` : '[CRITICAL] Emergency SOS Alert (not on a ride)';

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 500px; margin: 0 auto; border: 1px solid #f87171; border-radius: 16px; overflow: hidden; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 24px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 800;">🚨 EMERGENCY SOS ALERT</h1>
          <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">GreenRide AI Campus Safety Alert</p>
        </div>
        <div style="padding: 24px;">
          <p style="font-size: 15px; color: #111827;">An emergency alert was registered on campus.</p>
          <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 16px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Actor:</strong> ${actorName} (${actorRole})</p>
            <p style="margin: 4px 0;"><strong>Emergency Type:</strong> ${emergencyType}</p>
            <p style="margin: 4px 0;"><strong>Ride ID:</strong> ${rideLabel}</p>
          </div>
          <p style="font-size: 13px; color: #6b7280;">Please log into the Admin Safety Console immediately to review.</p>
        </div>
      </div>
    `;

    const sink = (process.env.SOS_EMAIL_SINK || '').trim();
    if (sink) {
      // Sandbox for demos/tests: recorded locally, never handed to a provider.
      sosEmailSink.push({ to: toEmail, subject, at: new Date() });
      if (sink !== 'memory') {
        const fs = await import('fs');
        fs.appendFileSync(sink, `${JSON.stringify({ to: toEmail, subject, at: new Date().toISOString() })}\n`);
      }
      logger.info(`[SOS EMAIL SINK] captured alert for ${toEmail} (not sent)`);
      return { status: 'simulated' };
    }

    const transporter = this.getTransporter();
    if (!transporter) {
      logger.info(`[EMERGENCY EMAIL SIMULATION] To: ${toEmail} | Type: ${emergencyType} (no mail provider configured; nothing sent)`);
      return { status: 'simulated' };
    }

    try {
      const info: any = await transporter.sendMail({ from: env.SMTP_FROM, to: toEmail, subject, html: htmlContent });
      const messageId = info && typeof info.messageId === 'string' ? info.messageId : undefined;
      logger.info(`📧 Emergency alert email accepted by the provider for ${toEmail}${messageId ? ` (${messageId})` : ''}`);
      return { status: 'accepted', messageId };
    } catch (error) {
      const message = (error as Error).message || 'unknown error';
      logger.error(`❌ Emergency alert email to ${toEmail} failed: ${message}`);
      return { status: 'failed', error: message.slice(0, 300) };
    }
  }

  /**
   * Send Generic Domain Event Notification Email
   */
  static async sendNotificationEmail(
    toEmail: string,
    title: string,
    message: string,
    actionUrl?: string
  ): Promise<boolean> {
    const transporter = this.getTransporter();

    const appUrl = appBaseUrl();
    let resolvedActionUrl = appUrl;
    if (actionUrl && typeof actionUrl === 'string') {
      if (actionUrl.startsWith('/') && !actionUrl.startsWith('//')) {
        resolvedActionUrl = `${appUrl}${actionUrl}`;
      } else if (actionUrl.startsWith(`${appUrl}/`) || actionUrl === appUrl) {
        resolvedActionUrl = actionUrl;
      }
    }

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 20px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 20px; font-weight: 800;">GreenRide AI</h1>
          <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Campus Notification</p>
        </div>
        <div style="padding: 24px;">
          <h2 style="margin-top: 0; color: #111827; font-size: 18px;">${escapeHtml(title)}</h2>
          <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">${escapeHtml(message)}</p>
          <div style="margin: 24px 0; text-align: center;">
            <a href="${escapeHtml(resolvedActionUrl)}" style="background-color: #10b981; color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">View in GreenRide</a>
          </div>
        </div>
        <div style="background-color: #f9fafb; padding: 12px; text-align: center; border-top: 1px solid #f3f4f6; color: #9ca3af; font-size: 11px;">
          &copy; ${new Date().getFullYear()} GreenRide AI Campus Commute.
        </div>
      </div>
    `;

    if (!transporter) {
      logger.info(`[NOTIFICATION EMAIL SIMULATION] To: ${toEmail} | Title: ${title}`);
      return true;
    }

    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: toEmail,
        subject: `[GreenRide] ${title}`,
        html: htmlContent,
      });

      logger.info(`📧 Notification email sent to ${toEmail}: ${title}`);
      return true;
    } catch (error) {
      logger.error(`❌ Failed to send notification email to ${toEmail}: ${(error as Error).message}`);
      return false;
    }
  }
}

