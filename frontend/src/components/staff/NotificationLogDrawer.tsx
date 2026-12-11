import { useQuery } from '@tanstack/react-query';
import { Bell, MessageSquare, Phone, X } from 'lucide-react';
import { useEffect } from 'react';
import { apiClient } from '../../api/client';
import type { NotificationDeliveryStatus } from '../../types/contract';
import { formatTime12h } from '../../utils/time';

export interface NotificationLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const DELIVERY_STATUS_STYLE: Record<NotificationDeliveryStatus, string> = {
  DELIVERED: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  SENT: 'bg-sky-50 text-sky-700 border border-sky-200',
  FAILED: 'bg-rose-50 text-rose-700 border border-rose-200',
};

function formatNotificationTimestamp(isoString: string): string {
  const datePart = isoString.slice(0, 10);
  const timePart = formatTime12h(isoString);
  return `${datePart} • ${timePart}`;
}

export function NotificationLogDrawer({
  isOpen,
  onClose,
}: NotificationLogDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const {
    data: notifications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['notifications', 50],
    queryFn: () => apiClient.getNotifications(50),
    enabled: isOpen,
  });

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-drawer-title"
        className="w-full max-w-md h-full bg-surface shadow-2xl flex flex-col border-l border-slate-200"
      >
        {/* Header */}
        <div className="bg-white px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-10 w-10 rounded-xl bg-soft-blue text-primary flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="notification-drawer-title"
                className="text-base font-bold text-ink truncate"
              >
                Notification Log
              </h2>
              <p className="text-xs text-muted">
                Latest {notifications.length} outbound alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification drawer"
            className="h-11 w-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-surface text-ink hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {isLoading && (
            <div className="space-y-3" aria-label="Loading notifications">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-28 rounded-3xl bg-white shadow-card animate-pulse"
                />
              ))}
            </div>
          )}

          {isError && (
            <div className="rounded-3xl bg-white p-5 shadow-card text-center space-y-3">
              <p className="text-xs text-muted">
                Could not load outbound notification logs.
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="min-h-[44px] rounded-xl bg-primary px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!isLoading && !isError && notifications.length === 0 && (
            <div className="rounded-3xl bg-white p-6 shadow-card text-center space-y-1">
              <p className="text-sm font-semibold text-ink">
                No notifications yet
              </p>
              <p className="text-xs text-muted">
                SMS and WhatsApp booking/delay alerts will appear here.
              </p>
            </div>
          )}

          {!isLoading &&
            !isError &&
            notifications.map((log) => (
              <article
                key={log.id}
                className="rounded-3xl bg-white p-4 shadow-card border border-slate-100 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        log.channel === 'WHATSAPP'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-soft-blue text-primary border border-primary/20'
                      }`}
                    >
                      <MessageSquare
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{log.channel}</span>
                    </span>

                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        DELIVERY_STATUS_STYLE[log.deliveryStatus]
                      }`}
                    >
                      {log.deliveryStatus}
                    </span>
                  </div>

                  <span className="text-[11px] font-medium text-muted">
                    {formatNotificationTimestamp(log.createdAt)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Phone className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                  <span>{log.recipientPhone}</span>
                </div>

                <p className="rounded-2xl bg-surface px-3 py-2.5 text-xs leading-relaxed text-ink break-words">
                  {log.messageBody}
                </p>
              </article>
            ))}
        </div>
      </aside>
    </div>
  );
}

export default NotificationLogDrawer;
