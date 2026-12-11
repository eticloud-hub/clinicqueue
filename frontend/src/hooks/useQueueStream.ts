import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import {
  API_BASE_URL,
  IS_MOCK_MODE,
  MOCK_SSE_EVENT_NAME,
} from '../api/client';
import type { QueueEventType, QueueSseEvent } from '../types/contract';
import { useAuth } from './useAuth';

export type QueueStreamScope = 'clinic' | 'doctor' | 'booking';
export type QueueStreamStatus = 'connected' | 'reconnecting';

export interface UseQueueStreamParams {
  scope: QueueStreamScope;
  id: string;
  enabled?: boolean;
}

export interface UseQueueStreamResult {
  status: QueueStreamStatus;
  lastEvent: QueueSseEvent | null;
}

const SSE_EVENT_TYPES: readonly QueueEventType[] = [
  'BOOKING_CREATED',
  'STATUS_UPDATED',
  'DELAY_APPLIED',
  'SUMMARY_READY',
  'BOOKING_CANCELLED',
];

const INVALIDATED_QUERY_KEYS = [
  ['queue'],
  ['slots'],
  ['tracker'],
  ['notifications'],
] as const;

export function useQueueStream(
  params: UseQueueStreamParams,
): UseQueueStreamResult {
  const { scope, id, enabled = true } = params;
  const queryClient = useQueryClient();
  const { token } = useAuth();

  const [status, setStatus] = useState<QueueStreamStatus>(() =>
    IS_MOCK_MODE ? 'connected' : 'reconnecting',
  );
  const [lastEvent, setLastEvent] = useState<QueueSseEvent | null>(null);

  const handleIncomingEvent = useCallback(
    (event: QueueSseEvent) => {
      if (scope === 'doctor' && id && event.doctorId !== id) {
        return;
      }

      setLastEvent(event);

      for (const queryKey of INVALIDATED_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    [scope, id, queryClient],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (IS_MOCK_MODE) {
      setStatus('connected');

      const onMockSse = (rawEvent: Event) => {
        const customEvent = rawEvent as CustomEvent<QueueSseEvent>;
        if (customEvent.detail) {
          handleIncomingEvent(customEvent.detail);
        }
      };

      window.addEventListener(MOCK_SSE_EVENT_NAME, onMockSse);
      return () => {
        window.removeEventListener(MOCK_SSE_EVENT_NAME, onMockSse);
      };
    }

    setStatus('reconnecting');

    const streamParams = new URLSearchParams({
      scope,
      id,
      token: token ?? '',
    });
    const streamUrl = `${API_BASE_URL}/events/stream?${streamParams.toString()}`;
    const eventSource = new EventSource(streamUrl);

    const parseAndHandle = (messageEvent: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(messageEvent.data) as QueueSseEvent;
        if (parsed && typeof parsed.type === 'string') {
          handleIncomingEvent(parsed);
        }
      } catch {
        // Ignore malformed or heartbeat SSE payloads.
      }
    };

    eventSource.onopen = () => {
      setStatus('connected');
    };

    eventSource.onerror = () => {
      setStatus('reconnecting');
    };

    eventSource.onmessage = parseAndHandle;

    for (const eventType of SSE_EVENT_TYPES) {
      eventSource.addEventListener(eventType, parseAndHandle);
    }

    return () => {
      eventSource.onopen = null;
      eventSource.onerror = null;
      eventSource.onmessage = null;
      for (const eventType of SSE_EVENT_TYPES) {
        eventSource.removeEventListener(eventType, parseAndHandle);
      }
      eventSource.close();
    };
  }, [enabled, scope, id, token, handleIncomingEvent]);

  return { status, lastEvent };
}
