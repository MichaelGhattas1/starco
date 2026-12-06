import { describe, expect, it } from 'vitest';
import { parseItinerary } from './itinerary';

describe('itinerary parser', () => {
  it('keeps each day and its activities in the original wording', () => {
    const plan = parseItinerary(`Day 1: Arrival in Aswan & Nile Cruise Check-in
- Flight from Cairo to Aswan.
- Meet and assist upon arrival at Aswan Airport.
- Transfer to the Nile Cruise.

Day 2: Kom Ombo & Edfu Temples
- Enjoy breakfast on board.
- Sail toward Kom Ombo.

Tour Highlights
- Philae Temple
- The High Dam`);

    expect(plan.days.map((day) => day.number)).toEqual([1, 2]);
    expect(plan.days[0]?.heading).toBe('Day 1: Arrival in Aswan & Nile Cruise Check-in');
    expect(plan.days[0]?.items).toEqual([
      'Flight from Cairo to Aswan.',
      'Meet and assist upon arrival at Aswan Airport.',
      'Transfer to the Nile Cruise.',
    ]);
    expect(plan.days[1]?.items).toEqual(['Enjoy breakfast on board.', 'Sail toward Kom Ombo.']);
    expect(plan.highlightsTitle).toBe('Tour Highlights');
    expect(plan.highlights).toEqual(['Philae Temple', 'The High Dam']);
  });

  it('recognizes Arabic day headings and highlights', () => {
    const plan = parseItinerary(`اليوم الأول: الوصول إلى أسوان
- رحلة من القاهرة إلى أسوان.
- الاستقبال في المطار.

اليوم الثاني: معبد كوم أمبو
- الإفطار على متن الباخرة.

أهم معالم الرحلة
- معبد فيلة
- السد العالي`);

    expect(plan.days.map((day) => [day.number, day.heading])).toEqual([
      [1, 'اليوم الأول: الوصول إلى أسوان'],
      [2, 'اليوم الثاني: معبد كوم أمبو'],
    ]);
    expect(plan.days[0]?.items).toEqual(['رحلة من القاهرة إلى أسوان.', 'الاستقبال في المطار.']);
    expect(plan.highlights).toEqual(['معبد فيلة', 'السد العالي']);
  });

  it('keeps a timed bullet as one activity', () => {
    const plan = parseItinerary(
      '• 08:00 AM – Hotel Pickup: Meet your private driver and licensed Egyptologist guide at your hotel.',
    );

    expect(plan.days).toEqual([
      {
        number: null,
        heading: '',
        items: ['08:00 AM – Hotel Pickup: Meet your private driver and licensed Egyptologist guide at your hotel.'],
      },
    ]);
  });

  it('splits an unstructured paragraph into sentences without merging them', () => {
    const plan = parseItinerary('Flight from Cairo to Aswan. Meet and assist upon arrival. Transfer to the Nile Cruise.');

    expect(plan.days[0]?.number).toBeNull();
    expect(plan.days[0]?.items).toEqual([
      'Flight from Cairo to Aswan.',
      'Meet and assist upon arrival.',
      'Transfer to the Nile Cruise.',
    ]);
  });

  it('reads markdown headings and list markup', () => {
    const plan = parseItinerary('<p>**Day 1: Arrival**</p><ul><li>Check in.</li><li>Dinner on board.</li></ul>');

    expect(plan.days[0]?.heading).toBe('Day 1: Arrival');
    expect(plan.days[0]?.items).toEqual(['Check in.', 'Dinner on board.']);
  });
});
