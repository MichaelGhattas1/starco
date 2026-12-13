import { BookingType } from './models';
import { readBookingResult, toBookingBody } from './booking-request';

describe('booking request', () => {
  it('sends a trip with the add-on flags and leaves hotel fields off the body', () => {
    const body = toBookingBody({
      bookingType: BookingType.Trip,
      encodedTripId: 'trip-1',
      serviceDate: '2026-12-20T12:00:00',
      quantity: 2,
      adults: 2,
      children: 1,
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
      includeTourGuide: true,
      includeMeetAndAssist: false,
    });

    expect(body).toEqual({
      bookingType: BookingType.Trip,
      encodedTripId: 'trip-1',
      serviceDate: '2026-12-20T12:00:00.000Z',
      quantity: 2,
      adults: 2,
      children: 1,
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
      includeTourGuide: true,
      includeMeetAndAssist: false,
    });
    expect(JSON.stringify(body)).not.toContain('encodedHotelId');
    expect(JSON.stringify(body)).not.toContain('roomsCount');
  });

  it('sends a hotel stay with counts inside the API limits', () => {
    const body = toBookingBody({
      bookingType: BookingType.Hotel,
      encodedHotelId: 'hotel-1',
      encodedRoomId: 'room-1',
      roomsCount: 1,
      adults: 2,
      checkIn: '2026-12-20T12:00:00',
      checkOut: '2026-12-21T12:00:00',
      extraBed: false,
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
      includeTourGuide: false,
      includeMeetAndAssist: true,
    });

    expect(body.roomsCount).toBe(1);
    expect(body.quantity).toBe(1);
    expect(body.adults).toBe(2);
    expect(body.children).toBe(0);
    expect(body.extraBed).toBe(false);
    expect(body.checkIn).toBe('2026-12-20T12:00:00.000Z');
    expect(body.includeTourGuide).toBe(false);
    expect(body.includeMeetAndAssist).toBe(false);
    expect(body.encodedTripId).toBeUndefined();
  });

  it('allows meet and assist only on transport bookings', () => {
    const transport = toBookingBody({
      bookingType: BookingType.Transport,
      encodedTransportId: 'ride-1',
      serviceDate: '2026-12-20T12:00:00',
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
      includeMeetAndAssist: true,
    });
    const trip = toBookingBody({
      bookingType: BookingType.Trip,
      encodedTripId: 'trip-1',
      serviceDate: '2026-12-20T12:00:00',
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
      includeMeetAndAssist: true,
    });

    expect(transport.includeMeetAndAssist).toBe(true);
    expect(trip.includeMeetAndAssist).toBe(false);
  });

  it('clamps counts that fall outside the booking contract', () => {
    const body = toBookingBody({
      bookingType: BookingType.Package,
      encodedPackageId: 'pack-1',
      serviceDate: '2026-12-20',
      quantity: 5000,
      adults: 0,
      children: 80,
      customerName: 'Ada Guest',
      customerEmail: 'user@example.com',
      customerPhone: '01000000000',
    });

    expect(body.quantity).toBe(1000);
    expect(body.adults).toBe(1);
    expect(body.children).toBe(50);
    expect(body.serviceDate).toBe('2026-12-20T12:00:00.000Z');
    expect(body.includeTourGuide).toBe(false);
    expect(body.includeMeetAndAssist).toBe(false);
  });

  it('reads the booking id from the create response', () => {
    expect(readBookingResult({ encodedId: 'abc', totalPrice: 10 }).encodedId).toBe('abc');
    expect(readBookingResult({ data: { id: 'nested', totalPrice: 4 } }).encodedId).toBe('nested');
    expect(readBookingResult('plain-id').encodedId).toBe('plain-id');
  });
});
