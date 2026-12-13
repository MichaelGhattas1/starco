import { plainText } from '../shared/plain-text';
import { firstImage, mediaUrl } from './media';
import {
  AboutUs,
  Hotel,
  PlazaEvent,
  Room,
  RoomType,
  TransportOffer,
  TravelPackage,
  Trip,
} from './models';

export type SearchCategory =
  | 'hotel'
  | 'room'
  | 'destination'
  | 'trip'
  | 'package'
  | 'event'
  | 'transport'
  | 'about';

export interface SearchHit {
  id: string;
  category: SearchCategory;
  title: string;
  description: string;
  place: string;
  image: string | null;
  link: string[];
  query: Record<string, string> | null;
  score: number;
  price: number | null;
  priceUnit: 'night' | 'person' | 'trip' | null;
  serviceType: string;
  availability: boolean | null;
}

export interface SearchRequest {
  text: string;
  category: SearchCategory | 'all';
  destination: string;
  minPrice: number | null;
  maxPrice: number | null;
  serviceType: string;
  availableOnly: boolean;
}

export interface SearchSource {
  hotels: Hotel[];
  rooms: Room[];
  trips: Trip[];
  transports: TransportOffer[];
  events: PlazaEvent[];
  packages: TravelPackage[];
  about: AboutUs | null;
}

export interface TextPart {
  text: string;
  mark: boolean;
}

export const SEARCH_CATEGORIES: SearchCategory[] = [
  'hotel',
  'destination',
  'room',
  'trip',
  'package',
  'event',
  'transport',
  'about',
];

type PickText = (en: string | null | undefined, ar: string | null | undefined) => string;

export function fold(value: string): string {
  return foldWithMap(value).text;
}

export function foldWithMap(value: string): { text: string; map: number[] } {
  const text: string[] = [];
  const map: number[] = [];
  let spaced = true;
  for (let index = 0; index < value.length; index += 1) {
    const original = value[index] ?? '';
    if (/[\u064B-\u0652\u0670\u0640]/.test(original)) {
      continue;
    }
    const char = original
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .toLowerCase();
    if (!/[\p{L}\p{N}]/u.test(char)) {
      if (!spaced && text.length) {
        text.push(' ');
        map.push(index);
        spaced = true;
      }
      continue;
    }
    text.push(char);
    map.push(index);
    spaced = false;
  }
  if (text[text.length - 1] === ' ') {
    text.pop();
    map.pop();
  }
  return { text: text.join(''), map };
}

export function scoreText(query: string, titles: string[], extra: string): number {
  const q = fold(query);
  if (q.length < 2) {
    return 0;
  }
  const names = titles.map((title) => fold(title)).filter(Boolean);
  const body = fold(extra);
  if (names.some((name) => name === q)) {
    return 100;
  }
  let score = 0;
  if (names.some((name) => name.startsWith(q))) {
    score = 84;
  } else if (names.some((name) => name.includes(q))) {
    score = 72;
  }
  if (body.includes(q)) {
    score = Math.max(score, 36);
  }
  const tokens = q.split(' ').filter((token) => token.length >= 2);
  const nameTokens = names.flatMap((name) => name.split(' ')).filter(Boolean);
  let matched = 0;
  for (const token of tokens) {
    if (names.some((name) => name.includes(token))) {
      matched += 1;
      score = Math.max(score, 56);
    } else if (near(token, nameTokens)) {
      matched += 1;
      score = Math.max(score, 48);
    } else if (token.length >= 3 && body.includes(token)) {
      matched += 1;
      score = Math.max(score, 30);
    }
  }
  if (tokens.length > 1 && matched === tokens.length) {
    score += 10;
  }
  if (q.length < 3) {
    const short = names.some((name) => name === q || name.split(' ').some((word) => word.startsWith(q)));
    return short ? Math.max(score, 72) : 0;
  }
  return score;
}

export function highlight(value: string, query: string): TextPart[] {
  const source = value ?? '';
  if (!source) {
    return [];
  }
  const folded = foldWithMap(source);
  const q = fold(query);
  const tokens = [q, ...q.split(' ')].filter((token, index, all) => token.length >= 2 && all.indexOf(token) === index);
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    let from = 0;
    while (from < folded.text.length) {
      const at = folded.text.indexOf(token, from);
      if (at < 0) {
        break;
      }
      const start = folded.map[at];
      const end = folded.map[at + token.length - 1];
      if (start != null && end != null) {
        ranges.push([start, end + 1]);
      }
      from = at + Math.max(token.length, 1);
    }
  }
  if (!ranges.length) {
    return [{ text: source, mark: false }];
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (!last || range[0] > last[1]) {
      merged.push([range[0], range[1]]);
    } else {
      last[1] = Math.max(last[1], range[1]);
    }
  }
  const parts: TextPart[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      parts.push({ text: source.slice(cursor, start), mark: false });
    }
    parts.push({ text: source.slice(start, end), mark: true });
    cursor = end;
  }
  if (cursor < source.length) {
    parts.push({ text: source.slice(cursor), mark: false });
  }
  return parts.filter((part) => part.text);
}

export function snippet(value: string | null | undefined, query: string, limit = 140): string {
  const text = plainText(value);
  if (text.length <= limit) {
    return text;
  }
  const folded = foldWithMap(text);
  const token = fold(query).split(' ').find((part) => part.length >= 3) ?? fold(query);
  const at = token ? folded.text.indexOf(token) : -1;
  if (at < 0) {
    return `${text.slice(0, limit).trim()}…`;
  }
  const origin = Math.max(0, (folded.map[at] ?? 0) - 36);
  const slice = text.slice(origin, origin + limit).trim();
  return `${origin > 0 ? '…' : ''}${slice}…`;
}

export function searchCatalog(source: SearchSource, request: SearchRequest, pick: PickText): SearchHit[] {
  const text = request.text.trim();
  if (fold(text).length < 2) {
    return [];
  }
  const hits = [
    ...source.hotels.flatMap((hotel) => hotelHit(hotel, text, pick)),
    ...destinationHits(source, text, pick),
    ...source.rooms.flatMap((room) => roomHit(room, source.hotels, text, pick)),
    ...source.trips.filter(isListed).flatMap((trip) => tripHit(trip, text, pick)),
    ...source.packages.filter(isListed).flatMap((item) => packageHit(item, text, pick)),
    ...source.events.filter(isListed).flatMap((event) => eventHit(event, text, pick)),
    ...source.transports.filter(isListed).flatMap((offer) => transportHit(offer, text, pick)),
    ...aboutHit(source.about, text),
  ];
  return hits
    .filter((hit) => matchesRequest(hit, request))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function groupHits(hits: SearchHit[]): Array<{ category: SearchCategory; hits: SearchHit[] }> {
  return SEARCH_CATEGORIES.flatMap((category) => {
    const grouped = hits.filter((hit) => hit.category === category);
    return grouped.length ? [{ category, hits: grouped }] : [];
  });
}

export function serviceTypeOptions(source: SearchSource, pick: PickText): Array<{ value: string; label: string }> {
  const vehicles = new Map<string, { en: string | null; ar: string | null }>();
  for (const offer of source.transports) {
    const value = (offer.vehicleType || offer.vehicleTypeAr || '').trim();
    if (value && !vehicles.has(value)) {
      vehicles.set(value, { en: offer.vehicleType, ar: offer.vehicleTypeAr });
    }
  }
  return [
    { value: 'single', label: 'single' },
    { value: 'double', label: 'double' },
    { value: 'suite', label: 'suite' },
    ...[...vehicles.entries()].map(([value, names]) => ({ value, label: pick(names.en, names.ar) || value })),
  ];
}

function matchesRequest(hit: SearchHit, request: SearchRequest): boolean {
  if (request.category !== 'all' && hit.category !== request.category) {
    return false;
  }
  const destination = fold(request.destination);
  if (destination) {
    const haystack = fold(`${hit.place} ${hit.title} ${hit.description}`);
    if (!haystack.includes(destination)) {
      return false;
    }
  }
  if (request.minPrice != null || request.maxPrice != null) {
    if (hit.price == null) {
      return false;
    }
    if (request.minPrice != null && hit.price < request.minPrice) {
      return false;
    }
    if (request.maxPrice != null && hit.price > request.maxPrice) {
      return false;
    }
  }
  if (request.serviceType && hit.serviceType !== request.serviceType) {
    return false;
  }
  if (request.availableOnly && hit.availability === false) {
    return false;
  }
  return true;
}

function hotelHit(hotel: Hotel, query: string, pick: PickText): SearchHit[] {
  if (!hotel.id) {
    return [];
  }
  const insight = hotel.insight;
  const extra = join([
    hotel.city,
    hotel.cityAr,
    hotel.address,
    hotel.addressAr,
    hotel.location,
    hotel.priceRange,
    hotel.description,
    hotel.descriptionAr,
    insight?.restaurantDescription,
    insight?.restaurantDescriptionAr,
    insight?.cafeDescription,
    insight?.cafeDescriptionAr,
  ]);
  const score = scoreText(query, [hotel.name ?? '', hotel.nameAr ?? ''], extra);
  if (!score) {
    return [];
  }
  const title = pick(hotel.name, hotel.nameAr) || hotel.name || hotel.nameAr || '';
  return [{
    id: `hotel:${hotel.id}`,
    category: 'hotel',
    title,
    description: snippet(pick(hotel.description, hotel.descriptionAr), query),
    place: pick(hotel.city, hotel.cityAr),
    image: firstImage(hotel.images) || mediaUrl(hotel.logo?.url),
    link: ['/hotels', hotel.id],
    query: null,
    score,
    price: null,
    priceUnit: null,
    serviceType: '',
    availability: hotel.numOfAvailableRoomsToReserve + hotel.numOfAvailableSuitesToReserve > 0,
  }];
}

function destinationHits(source: SearchSource, query: string, pick: PickText): SearchHit[] {
  const cities = new Map<string, { en: string | null; ar: string | null; image: string | null }>();
  for (const hotel of source.hotels) {
    rememberCity(cities, hotel.city, hotel.cityAr, firstImage(hotel.images));
  }
  for (const trip of source.trips) {
    rememberCity(cities, trip.city, trip.cityAr, firstImage(trip.images));
  }
  for (const event of source.events) {
    rememberCity(cities, event.location, event.locationAr, firstImage(event.images));
  }
  const hits: SearchHit[] = [];
  for (const [key, city] of cities) {
    const score = scoreText(query, [city.en ?? '', city.ar ?? ''], '');
    if (!score) {
      continue;
    }
    const name = pick(city.en, city.ar);
    const cityQuery = (city.en || city.ar || '').trim();
    hits.push({
      id: `destination:${key}`,
      category: 'destination',
      title: name,
      description: '',
      place: name,
      image: city.image,
      link: ['/hotels'],
      query: cityQuery ? { city: cityQuery } : null,
      score: Math.min(score, 90),
      price: null,
      priceUnit: null,
      serviceType: '',
      availability: null,
    });
  }
  return hits;
}

function roomHit(room: Room, hotels: Hotel[], query: string, pick: PickText): SearchHit[] {
  if (!room.id) {
    return [];
  }
  const hotel = hotels.find((item) => item.id && sameName(item.name, item.nameAr, room.hotelName));
  const extra = join([room.hotelName, hotel?.city, hotel?.cityAr, roomKey(room.type)]);
  const score = scoreText(query, [room.name ?? '', room.nameAr ?? '', room.hotelName ?? ''], extra);
  if (!score) {
    return [];
  }
  const title = pick(room.name, room.nameAr) || room.name || room.nameAr || '';
  return [{
    id: `room:${room.id}`,
    category: 'room',
    title,
    description: room.hotelName ?? '',
    place: pick(hotel?.city, hotel?.cityAr) || room.hotelName || '',
    image: firstImage(room.images),
    link: hotel?.id ? ['/hotels', hotel.id] : ['/hotels'],
    query: hotel?.id ? null : room.hotelName ? { q: room.hotelName } : null,
    score,
    price: room.pricePerNight,
    priceUnit: 'night',
    serviceType: roomKey(room.type),
    availability: null,
  }];
}

function tripHit(trip: Trip, query: string, pick: PickText): SearchHit[] {
  if (!trip.id) {
    return [];
  }
  const extra = join([trip.city, trip.cityAr, trip.description, trip.descriptionAr, trip.itinerary, trip.itineraryAr, trip.priceRange]);
  const score = scoreText(query, [trip.name ?? '', trip.nameAr ?? ''], extra);
  if (!score) {
    return [];
  }
  return [{
    id: `trip:${trip.id}`,
    category: 'trip',
    title: pick(trip.name, trip.nameAr) || trip.name || trip.nameAr || '',
    description: snippet(pick(trip.description, trip.descriptionAr) || pick(trip.itinerary, trip.itineraryAr), query),
    place: pick(trip.city, trip.cityAr),
    image: firstImage(trip.images),
    link: ['/trips', trip.id],
    query: null,
    score,
    price: trip.pricePerPerson,
    priceUnit: 'person',
    serviceType: '',
    availability: trip.isActive,
  }];
}

function packageHit(item: TravelPackage, query: string, pick: PickText): SearchHit[] {
  if (!item.id) {
    return [];
  }
  const included = [...(item.trips ?? []), ...(item.transports ?? []), ...(item.events ?? [])]
    .flatMap((part) => [part.name, part.nameAr]);
  const extra = join([item.description, item.descriptionAr, item.hotelName, item.hotelNameAr, item.roomName, item.roomNameAr, item.priceRange, ...included]);
  const score = scoreText(query, [item.name ?? '', item.nameAr ?? ''], extra);
  if (!score) {
    return [];
  }
  return [{
    id: `package:${item.id}`,
    category: 'package',
    title: pick(item.name, item.nameAr) || item.name || item.nameAr || '',
    description: snippet(pick(item.description, item.descriptionAr), query),
    place: pick(item.hotelName, item.hotelNameAr),
    image: firstImage(item.images),
    link: ['/packages', item.id],
    query: null,
    score,
    price: item.packagePrice,
    priceUnit: null,
    serviceType: '',
    availability: item.isActive,
  }];
}

function eventHit(event: PlazaEvent, query: string, pick: PickText): SearchHit[] {
  if (!event.id) {
    return [];
  }
  const extra = join([event.location, event.locationAr, event.description, event.descriptionAr, event.priceRange]);
  const score = scoreText(query, [event.name ?? '', event.nameAr ?? ''], extra);
  if (!score) {
    return [];
  }
  return [{
    id: `event:${event.id}`,
    category: 'event',
    title: pick(event.name, event.nameAr) || event.name || event.nameAr || '',
    description: snippet(pick(event.description, event.descriptionAr), query),
    place: pick(event.location, event.locationAr),
    image: firstImage(event.images),
    link: ['/events', event.id],
    query: null,
    score,
    price: event.ticketPrice,
    priceUnit: null,
    serviceType: '',
    availability: event.isActive,
  }];
}

function transportHit(offer: TransportOffer, query: string, pick: PickText): SearchHit[] {
  if (!offer.id) {
    return [];
  }
  const extra = join([
    offer.vehicleType,
    offer.vehicleTypeAr,
    offer.pickupLocation,
    offer.pickupLocationAr,
    offer.dropoffLocation,
    offer.dropoffLocationAr,
    offer.description,
    offer.descriptionAr,
    offer.priceRange,
  ]);
  const score = scoreText(query, [offer.name ?? '', offer.nameAr ?? ''], extra);
  if (!score) {
    return [];
  }
  const pickup = pick(offer.pickupLocation, offer.pickupLocationAr);
  const dropoff = pick(offer.dropoffLocation, offer.dropoffLocationAr);
  return [{
    id: `transport:${offer.id}`,
    category: 'transport',
    title: pick(offer.name, offer.nameAr) || offer.name || offer.nameAr || '',
    description: snippet(pick(offer.description, offer.descriptionAr), query),
    place: [pickup, dropoff].filter(Boolean).join(' – '),
    image: firstImage(offer.images),
    link: ['/transport', offer.id],
    query: null,
    score,
    price: offer.pricePerTrip,
    priceUnit: 'trip',
    serviceType: (offer.vehicleType || offer.vehicleTypeAr || '').trim(),
    availability: offer.isActive && offer.availableVehicles > 0,
  }];
}

function aboutHit(about: AboutUs | null, query: string): SearchHit[] {
  if (!about) {
    return [];
  }
  const extra = join([about.subTittle, about.description]);
  const score = scoreText(query, [about.tittle ?? ''], extra);
  if (!score) {
    return [];
  }
  const image = about.square1ImageId;
  return [{
    id: 'about',
    category: 'about',
    title: about.tittle || '',
    description: snippet(about.description, query),
    place: about.subTittle || '',
    image: image && typeof image === 'object' ? mediaUrl(image.url) : null,
    link: ['/about'],
    query: null,
    score,
    price: null,
    priceUnit: null,
    serviceType: '',
    availability: null,
  }];
}

function rememberCity(
  cities: Map<string, { en: string | null; ar: string | null; image: string | null }>,
  en: string | null,
  ar: string | null,
  image: string | null,
): void {
  const label = (en || ar || '').trim();
  if (!label) {
    return;
  }
  const key = fold(label);
  const current = cities.get(key);
  if (!current) {
    cities.set(key, { en, ar, image });
    return;
  }
  if (!current.image && image) {
    current.image = image;
  }
  if (!current.ar && ar) {
    current.ar = ar;
  }
}

function sameName(en: string | null | undefined, ar: string | null | undefined, hotelName: string | null): boolean {
  const target = fold(hotelName ?? '');
  if (!target) {
    return false;
  }
  return fold(en ?? '') === target || fold(ar ?? '') === target;
}

function roomKey(type: RoomType): string {
  if (type === RoomType.Double) {
    return 'double';
  }
  if (type === RoomType.Suite) {
    return 'suite';
  }
  return 'single';
}

function isListed(item: { isActive?: boolean | null }): boolean {
  return item.isActive !== false;
}

function join(values: Array<string | null | undefined>): string {
  return values.map((value) => plainText(value)).filter(Boolean).join(' ');
}

function near(token: string, words: string[]): boolean {
  if (token.length < 4) {
    return false;
  }
  const limit = token.length >= 7 ? 2 : 1;
  return words.some((word) => Math.abs(word.length - token.length) <= limit && editDistance(token, word) <= limit);
}

function editDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0] ?? 0;
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = previous[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min((previous[j] ?? 0) + 1, (previous[j - 1] ?? 0) + 1, diagonal + cost);
      diagonal = saved;
    }
  }
  return previous[b.length] ?? 0;
}
