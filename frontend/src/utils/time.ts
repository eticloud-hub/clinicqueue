const IST_OFFSET_MINUTES = 5 * 60 + 30;
const MS_PER_MINUTE = 60_000;
const E164_PHONE_REGEX = /^\+[1-9]\d{7,14}$/;
const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface ShortDateParts {
  dayName: string;
  dayNumber: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toIstShiftedDate(isoString: string): Date {
  const epochMs = Date.parse(isoString);
  if (Number.isNaN(epochMs)) {
    throw new Error(`Invalid ISO-8601 timestamp: "${isoString}"`);
  }
  return new Date(epochMs + IST_OFFSET_MINUTES * MS_PER_MINUTE);
}

/**
 * Formats an ISO-8601 timestamp into a 12-hour clock string in +05:30 (e.g. "09:40 AM").
 */
export function formatTime12h(isoString: string): string {
  const ist = toIstShiftedDate(isoString);
  const hours24 = ist.getUTCHours();
  const minutes = ist.getUTCMinutes();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;

  return `${pad2(hours12)}:${pad2(minutes)} ${period}`;
}

/**
 * Formats a YYYY-MM-DD date string into short day name and day number (e.g. { dayName: "Tue", dayNumber: "8" }).
 */
export function formatShortDate(dateString: string): ShortDateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${dateString}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${dateString}"`);
  }

  const dayName = SHORT_DAY_NAMES[utcDate.getUTCDay()] ?? '';
  const dayNumber = String(utcDate.getUTCDate());

  return { dayName, dayNumber };
}

/**
 * Validates international E.164 phone numbers matching /^\+[1-9]\d{7,14}$/.
 */
export function isValidE164Phone(phone: string): boolean {
  return E164_PHONE_REGEX.test(phone);
}

/**
 * Returns a new ISO-8601 timestamp with +05:30 offset shifted forward by the given minutes.
 */
export function addMinutesToIso(isoString: string, minutes: number): string {
  if (!Number.isFinite(minutes)) {
    throw new Error(`Invalid minute offset: ${minutes}`);
  }

  const epochMs = Date.parse(isoString);
  if (Number.isNaN(epochMs)) {
    throw new Error(`Invalid ISO-8601 timestamp: "${isoString}"`);
  }

  const shifted = new Date(
    epochMs + (minutes + IST_OFFSET_MINUTES) * MS_PER_MINUTE,
  );

  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hours = pad2(shifted.getUTCHours());
  const mins = pad2(shifted.getUTCMinutes());
  const secs = pad2(shifted.getUTCSeconds());

  return `${year}-${month}-${day}T${hours}:${mins}:${secs}+05:30`;
}
