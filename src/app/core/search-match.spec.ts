import { describe, expect, it } from 'vitest';
import { Hotel, Room, RoomType, Trip } from './models';
import { highlight, scoreText, searchCatalog, snippet } from './search-match';

const pick = (en: string | null | undefined, ar: string | null | undefined) => (en || ar || '').trim();

describe('search matching', () => {
  it('ranks an exact title above a description mention', () => {
    const exact = scoreText('Cairo', ['Cairo'], '');
    const mentioned = scoreText('Cairo', ['Nile cruise'], 'Departure from Cairo airport');
    expect(exact).toBeGreaterThan(mentioned);
    expect(exact).toBe(100);
  });

  it('matches Arabic spelling variants and partial English names', () => {
    expect(scoreText('القاهره', ['القاهرة'], '')).toBe(100);
    expect(scoreText('cleoptra', ['Cleopatra'], '')).toBeGreaterThan(0);
    expect(scoreText('cai', ['Cairo day trip'], '')).toBeGreaterThan(0);
    expect(scoreText('ca', ['Local vacation'], 'capacity')).toBe(0);
  });

  it('highlights the matched word without changing the rest of the title', () => {
    expect(highlight('Cleopatra Hotel', 'cleo')).toEqual([
      { text: 'Cleo', mark: true },
      { text: 'patra Hotel', mark: false },
    ]);
  });

  it('keeps a short description around the matching words', () => {
    const text = `${'word '.repeat(40)}Giza pyramids ${'word '.repeat(40)}`;
    const summary = snippet(text, 'pyramids', 80);
    expect(summary).toContain('Giza pyramids');
    expect(summary.startsWith('…')).toBe(true);
  });

  it('searches hotels, rooms, and trips and keeps the hotel name match first', () => {
    const hits = searchCatalog(
      {
        hotels: [hotel({ id: 'h1', name: 'Cleopatra', city: 'Cairo', cityAr: 'القاهرة' })],
        rooms: [room({ id: 'r1', name: 'Standard Double Room', hotelName: 'Cleopatra', type: RoomType.Double })],
        trips: [trip({ id: 't1', name: 'Cairo day tour', city: 'Cairo', description: 'Visit Giza' })],
        transports: [],
        events: [],
        packages: [],
        about: null,
      },
      { text: 'Cleopatra', category: 'all', destination: '', minPrice: null, maxPrice: null, serviceType: '', availableOnly: false },
      pick,
    );
    expect(hits.map((hit) => hit.category)).toEqual(['hotel', 'room']);
    expect(hits[0]?.link).toEqual(['/hotels', 'h1']);
    expect(hits[1]?.link).toEqual(['/hotels', 'h1']);
    expect(hits[1]?.serviceType).toBe('double');
  });

  it('filters by category, destination, and price', () => {
    const source = {
      hotels: [hotel({ id: 'h1', name: 'Salma', city: 'Giza' })],
      rooms: [],
      trips: [
        trip({ id: 't1', name: 'Giza pyramids', city: 'Giza', pricePerPerson: 500 }),
        trip({ id: 't2', name: 'Giza night', city: 'Giza', pricePerPerson: 2000 }),
      ],
      transports: [],
      events: [],
      packages: [],
      about: null,
    };
    const request = {
      text: 'Giza',
      category: 'trip' as const,
      destination: 'Giza',
      minPrice: 1000,
      maxPrice: null,
      serviceType: '',
      availableOnly: false,
    };
    const hits = searchCatalog(source, request, pick);
    expect(hits.map((hit) => hit.id)).toEqual(['trip:t2']);
  });
});

function hotel(partial: Partial<Hotel>): Hotel {
  return {
    id: 'h1',
    name: 'Hotel',
    nameAr: null,
    description: null,
    descriptionAr: null,
    address: null,
    addressAr: null,
    city: null,
    cityAr: null,
    location: null,
    phone: null,
    email: null,
    rating: 0,
    instagram: null,
    facebook: null,
    whatsApp: null,
    space: null,
    priceRange: null,
    numOfAvailableRoomsToReserve: 2,
    numOfAvailableSuitesToReserve: 0,
    images: null,
    logo: null,
    insight: null,
    ...partial,
  };
}

function room(partial: Partial<Room>): Room {
  return {
    id: 'r1',
    name: 'Room',
    nameAr: null,
    hotelName: null,
    type: RoomType.Single,
    pricePerNight: 100,
    extraBed: false,
    priceForExtraBed: 0,
    maxSleep: 2,
    features: null,
    images: null,
    ...partial,
  };
}

function trip(partial: Partial<Trip>): Trip {
  return {
    id: 't1',
    name: 'Trip',
    nameAr: null,
    description: null,
    descriptionAr: null,
    city: null,
    cityAr: null,
    itinerary: null,
    itineraryAr: null,
    durationDays: 1,
    durationHours: 0,
    pricePerPerson: 100,
    pricePerChild: 0,
    priceRange: null,
    maxCapacity: 10,
    startDate: null,
    endDate: null,
    isActive: true,
    images: null,
    ...partial,
  };
}
