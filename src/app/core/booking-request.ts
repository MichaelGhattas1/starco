import { BookingRequest, BookingResult, BookingType } from './models';

/** POST /api/bookings accepts only BookingRequestDto. Extra keys are rejected. */
export function toBookingBody(input: BookingRequest): BookingRequest {
  const bookingType = input.bookingType ?? BookingType.Hotel;
  const body: BookingRequest = {
    bookingType,
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim(),
    customerPhone: input.customerPhone.trim(),
    adults: clamp(input.adults, 1, 50, 1),
    children: clamp(input.children, 0, 50, 0),
    quantity: clamp(input.quantity, 1, 1000, 1),
    includeTourGuide: input.includeTourGuide === true,
    includeMeetAndAssist: bookingType === BookingType.Transport && input.includeMeetAndAssist === true,
  };

  if (bookingType === BookingType.Hotel) {
    body.encodedHotelId = text(input.encodedHotelId);
    body.encodedRoomId = text(input.encodedRoomId);
    body.roomsCount = clamp(input.roomsCount, 1, 20, 1);
    body.quantity = clamp(input.quantity ?? input.roomsCount, 1, 1000, 1);
    body.checkIn = stamp(input.checkIn);
    body.checkOut = stamp(input.checkOut);
    body.extraBed = input.extraBed === true;
    return body;
  }

  body.serviceDate = stamp(input.serviceDate);
  if (bookingType === BookingType.Trip) {
    body.encodedTripId = text(input.encodedTripId);
  } else if (bookingType === BookingType.Transport) {
    body.encodedTransportId = text(input.encodedTransportId);
  } else if (bookingType === BookingType.Event) {
    body.encodedEventId = text(input.encodedEventId);
  } else if (bookingType === BookingType.Package) {
    body.encodedPackageId = text(input.encodedPackageId);
  }
  return body;
}

export function readBookingResult(value: unknown): BookingResult {
  if (typeof value === 'string' && value.trim()) {
    return emptyResult(value.trim());
  }
  if (!value || typeof value !== 'object') {
    return emptyResult(null);
  }
  const record = value as Record<string, unknown>;
  const encodedId =
    text(record['encodedId']) ?? text(record['id']) ?? text(record['bookingId']) ?? text(record['encodedBookingId']) ?? null;
  const nested = record['data'];
  if (!encodedId && nested && typeof nested === 'object') {
    return readBookingResult(nested);
  }
  const total = Number(record['totalPrice']);
  return {
    ...(record as unknown as BookingResult),
    encodedId,
    totalPrice: Number.isFinite(total) ? total : 0,
  };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const amount = Math.trunc(Number(value));
  if (!Number.isFinite(amount)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, amount));
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Date-time with a Z suffix, matching the booking API sample. */
function stamp(value: string | undefined): string | undefined {
  const raw = text(value);
  if (!raw) {
    return undefined;
  }
  if (/Z$|[+-]\d{2}:\d{2}$/.test(raw)) {
    return raw;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)) {
    return `${raw}.000Z`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return `${raw}T12:00:00.000Z`;
  }
  return raw;
}

function emptyResult(encodedId: string | null): BookingResult {
  return {
    encodedId,
    encodedHotelId: null,
    encodedRoomId: null,
    totalPrice: 0,
    checkIn: '',
    checkOut: '',
    customerName: null,
    customerEmail: null,
    customerPhone: null,
    isPaid: false,
    paymentReference: null,
    status: null,
  };
}
