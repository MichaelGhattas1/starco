import { partyBase, quantityBase, quotedTourGuideFee, tourGuideOffered, tourGuideUnit, withTourGuide } from './tour-guide';

describe('tour guide fee', () => {
  it('stays at zero unless the guest opts in', () => {
    expect(quotedTourGuideFee(50, false)).toBe(0);
    expect(quotedTourGuideFee(0, true)).toBe(0);
    expect(quotedTourGuideFee(null, true)).toBe(0);
    expect(quotedTourGuideFee(-10, true)).toBe(0);
  });

  it('adds the configured fee once to the base price', () => {
    expect(withTourGuide(300, 50, true)).toBe(350);
    expect(withTourGuide(300, 50, false)).toBe(300);
    expect(withTourGuide(300, 50, true)).toBe(350);
  });

  it('offers the service from the enabled flag and keeps a zero fee visible', () => {
    expect(tourGuideOffered(30, false)).toBe(false);
    expect(tourGuideOffered(Number.NaN, true)).toBe(false);
    expect(tourGuideOffered(0, true)).toBe(true);
    expect(tourGuideUnit(30, true)).toBe(30);
    expect(tourGuideUnit(0, true)).toBe(0);
  });

  it('prices a trip party and a package quantity without folding the guide in twice', () => {
    const trip = partyBase(100, 40, 2, 1);
    expect(trip).toBe(240);
    expect(withTourGuide(trip, 50, true)).toBe(290);
    expect(withTourGuide(quantityBase(500, 2), 80, true)).toBe(1080);
  });
});