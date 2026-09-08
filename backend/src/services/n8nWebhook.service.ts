import { logger } from '../config/logger.js';

export interface DriverVerificationWebhookPayload {
  event: 'driver.verification_submitted' | 'driver.manual_review_required' | 'driver.status_updated';
  driverUserId: string;
  email: string;
  fullName: string;
  verificationStatus: string;
  verificationScore: number;
  mismatchReasons?: string[];
  timestamp: string;
}

export class N8nWebhookService {
  /**
   * Optional background webhook dispatcher for n8n workflow automation.
   * Catches errors silently so core driver verification is NEVER blocked if n8n is offline.
   */
  static async triggerWebhook(payload: DriverVerificationWebhookPayload): Promise<void> {
    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    if (!webhookUrl) {
      logger.info(`[n8n Webhook Skipped] N8N_WEBHOOK_URL not configured. Event "${payload.event}" logged locally.`);
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        logger.info(`[n8n Webhook Sent] Event: "${payload.event}" for driver ${payload.email} (Status: ${response.status})`);
      } else {
        logger.warn(`[n8n Webhook Warning] Webhook responded with status: ${response.status}`);
      }
    } catch (error: any) {
      logger.warn(`[n8n Webhook Non-Blocking Error] Could not reach n8n server: ${error.message}`);
    }
  }
}
