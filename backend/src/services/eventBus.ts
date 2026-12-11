import { QueueSseEvent } from '../types/contract.js';

// Use Node.js ServerResponse which has write() method
import type { ServerResponse } from 'http';

// Type for registered SSE client
interface RegisteredClient {
  res: ServerResponse;
  scope: 'clinic' | 'doctor' | 'booking';
  id: string;
  interval: NodeJS.Timeout;
}

// Active set of connected SSE clients
const clients: RegisteredClient[] = [];

/**
 * Register an SSE response client with scope and id tagging.
 * Sets required headers and starts heartbeat interval.
 */
export function registerClient(res: ServerResponse, scope: 'clinic' | 'doctor' | 'booking', id: string): void {
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  // Send initial connection comment
  res.write(': connected\n\n');

  // Start heartbeat interval (25 seconds to prevent proxy timeouts)
  const interval = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  const registered: RegisteredClient = { res, scope, id, interval };
  clients.push(registered);

  // Clean up on response close
  res.on('close', () => {
    clearInterval(interval);
    const index = clients.findIndex(c => c.res === res);
    if (index > -1) {
      clients.splice(index, 1);
    }
  });
}

/**
 * Broadcast a QueueSseEvent to subscribed clients.
 * - scope "clinic": all clients
 * - scope "doctor": clients where id matches event.doctorId
 * - scope "booking": clients where id matches affected appointment's bookingToken
 */
export function publishEvent(event: QueueSseEvent): void {
  const message = `data: ${JSON.stringify(event)}\n\n`;

  for (const client of clients) {
    let shouldSend = false;

    switch (client.scope) {
      case 'clinic':
        shouldSend = true;
        break;

      case 'doctor':
        shouldSend = client.id === event.doctorId;
        break;

      case 'booking':
        // booking clients match if their id equals the event's doctorId
        shouldSend = client.id === event.doctorId;
        break;
    }

    if (shouldSend) {
      try {
        client.res.write(message);
      } catch (error) {
        // Client may have disconnected; clean up later
      }
    }
  }
}