import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import type { Appointment } from '../types/contract.js';

function info(message: string, ...optionalParams: unknown[]): void {
  console.log(`[NotificationService] ${message}`, ...optionalParams);
}

function error(message: string, ...optionalParams: unknown[]): void {
  console.error(`[NotificationService] ${message}`, ...optionalParams);
}

function isTwilioConfigured(): boolean {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const phone = env.TWILIO_PHONE_NUMBER;
  if (!sid || !token || !phone) return false;
  if (
    sid.startsWith('your_') ||
    token.startsWith('your_') ||
    phone.startsWith('your_') ||
    sid === 'ACtest'
  ) {
    return false;
  }
  return sid.startsWith('AC');
}

function formatAppointmentTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'your scheduled time';
  }
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

async function logNotificationSafe(params: {
  appointmentId: string;
  channel: string;
  recipientPhone: string;
  messageBody: string;
  providerSid: string | null;
  deliveryStatus: string;
}): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO notification_logs (appointment_id, channel, recipient_phone, message_body, provider_sid, delivery_status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())`,
      [
        params.appointmentId,
        params.channel,
        params.recipientPhone,
        params.messageBody,
        params.providerSid,
        params.deliveryStatus,
      ],
    );
  } catch (dbErr) {
    error(
      `Failed to persist notification log for ${params.appointmentId}:`,
      dbErr,
    );
  }
}

/**
 * Send appointment confirmation SMS via Twilio or sandbox mode.
 * Only sends if appointment.smsOptIn is true.
 * Persists the attempt to notification_logs.
 */
export async function sendAppointmentConfirmation(
  appointment: Appointment,
): Promise<void> {
  try {
    if (!appointment.smsOptIn) {
      info(`SMS skipped for appointment ${appointment.id}: smsOptIn is false`);
      return;
    }

    const recipientPhone = appointment.patientPhone;
    const formattedTime = formatAppointmentTime(appointment.scheduledStartTime);
    const messageBody = `Your appointment is confirmed for ${formattedTime}. Token: ${appointment.bookingToken}. ClinicQueue`;

    if (isTwilioConfigured()) {
      try {
        const twilioModule = await import('twilio');
        const createTwilio = twilioModule.default;
        const client = createTwilio(
          env.TWILIO_ACCOUNT_SID,
          env.TWILIO_AUTH_TOKEN,
        );

        const message = await client.messages.create({
          body: messageBody,
          from: env.TWILIO_PHONE_NUMBER,
          to: recipientPhone,
        });

        await logNotificationSafe({
          appointmentId: appointment.id,
          channel: 'SMS',
          recipientPhone,
          messageBody,
          providerSid: message.sid,
          deliveryStatus: 'DELIVERED',
        });

        info(`SMS sent via Twilio to ${recipientPhone}, sid: ${message.sid}`);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        error(`Twilio SMS failed for ${recipientPhone}: ${errMsg}`);

        await logNotificationSafe({
          appointmentId: appointment.id,
          channel: 'SMS',
          recipientPhone,
          messageBody,
          providerSid: null,
          deliveryStatus: 'FAILED',
        });
      }
    } else {
      info(`[SANDBOX] SMS sent to ${recipientPhone}: ${messageBody}`);

      await logNotificationSafe({
        appointmentId: appointment.id,
        channel: 'SMS',
        recipientPhone,
        messageBody,
        providerSid: 'sandbox-demo',
        deliveryStatus: 'DELIVERED',
      });
    }
  } catch (outerErr) {
    error(
      `Unexpected error sending confirmation for ${appointment.id}:`,
      outerErr,
    );
  }
}

/**
 * Send delay alerts for updated appointments in parallel.
 * Uses Promise.allSettled for batch processing.
 * Persists every attempt to notification_logs.
 */
export async function sendDelayAlerts(
  updatedAppointments: Appointment[],
): Promise<void> {
  if (updatedAppointments.length === 0) {
    info('No appointments to send delay alerts for');
    return;
  }

  const twilioEnabled = isTwilioConfigured();

  const results = await Promise.allSettled(
    updatedAppointments.map(async (appointment) => {
      if (!appointment.smsOptIn) {
        return {
          appointmentId: appointment.id,
          status: 'skipped',
          reason: 'smsOptIn false',
        };
      }

      const recipientPhone = appointment.patientPhone;
      const messageBody = `Your appointment ${appointment.id} has been delayed. Estimated new start time: ${formatAppointmentTime(appointment.expectedStartTime)}. ClinicQueue`;

      if (twilioEnabled) {
        try {
          const twilioModule = await import('twilio');
          const createTwilio = twilioModule.default;
          const client = createTwilio(
            env.TWILIO_ACCOUNT_SID,
            env.TWILIO_AUTH_TOKEN,
          );

          const message = await client.messages.create({
            body: messageBody,
            from: env.TWILIO_PHONE_NUMBER,
            to: recipientPhone,
          });

          await logNotificationSafe({
            appointmentId: appointment.id,
            channel: 'SMS',
            recipientPhone,
            messageBody,
            providerSid: message.sid,
            deliveryStatus: 'DELIVERED',
          });

          return {
            appointmentId: appointment.id,
            status: 'sent',
            twilioSid: message.sid,
          };
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          error(`Twilio delay alert failed for ${appointment.id}: ${errMsg}`);

          await logNotificationSafe({
            appointmentId: appointment.id,
            channel: 'SMS',
            recipientPhone,
            messageBody,
            providerSid: null,
            deliveryStatus: 'FAILED',
          });

          return { appointmentId: appointment.id, status: 'failed' };
        }
      } else {
        info(
          `[SANDBOX] Delay alert sent to ${recipientPhone} for appointment ${appointment.id}`,
        );

        await logNotificationSafe({
          appointmentId: appointment.id,
          channel: 'SMS',
          recipientPhone,
          messageBody,
          providerSid: 'sandbox-demo',
          deliveryStatus: 'DELIVERED',
        });

        return { appointmentId: appointment.id, status: 'sent' };
      }
    }),
  );

  const settled = results as Array<{
    status: 'fulfilled' | 'rejected';
    value?: any;
  }>;
  const sentCount = settled.filter(
    (r) => r.status === 'fulfilled' && r.value?.status === 'sent',
  ).length;
  const failedCount = settled.filter(
    (r) => r.status === 'fulfilled' && r.value?.status === 'failed',
  ).length;
  const skippedCount = settled.filter(
    (r) => r.status === 'fulfilled' && r.value?.reason === 'smsOptIn false',
  ).length;

  info(
    `Delay alerts complete: ${sentCount} sent, ${failedCount} failed, ${skippedCount} skipped`,
  );
}

/**
 * Get recent notifications from notification_logs, ordered by created_at DESC.
 * @param limit Maximum number of notifications to return (default: 50)
 */
export async function getRecentNotifications(limit = 50) {
  const result = await pool.query(
    `SELECT id, appointment_id, channel, recipient_phone, message_body, provider_sid, delivery_status, created_at
     FROM notification_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );

  return result.rows.map((row: any) => ({
    id: row.id,
    appointmentId: row.appointment_id,
    channel: row.channel,
    recipientPhone: row.recipient_phone,
    messageBody: row.message_body,
    deliveryStatus: row.delivery_status,
    createdAt: row.created_at,
  }));
}
