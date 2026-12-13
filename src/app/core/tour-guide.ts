/**
 * The booking API stores one tour-guide price and accepts only includeTourGuide.
 * There is no per-person or per-quantity multiplier, so the fee is once per booking.
 */
export function tourGuideUnit(fee: number | null | undefined, enabled: boolean): number {
  if (!enabled) {
    return 0;
  }
  const amount = Number(fee);
  if (!Number.isFinite(amount) || amount < 0) {
    return 0;
  }
  return amount;
}

export function tourGuideOffered(fee: number | null | undefined, enabled: boolean): boolean {
  if (!enabled) {
    return false;
  }
  const amount = Number(fee);
  return Number.isFinite(amount) && amount >= 0;
}

/** Flat tour-guide add-on. Included once, and only when the guest opts in. */
export function quotedTourGuideFee(fee: number | null | undefined, include: boolean): number {
  if (!include) {
    return 0;
  }
  const amount = Number(fee);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  return amount;
}

/** Base price plus the tour-guide fee a single time. */
export function withTourGuide(base: number, fee: number | null | undefined, include: boolean): number {
  const baseAmount = Number(base);
  const safeBase = Number.isFinite(baseAmount) ? baseAmount : 0;
  return safeBase + quotedTourGuideFee(fee, include);
}

export function partyBase(pricePerPerson: number, pricePerChild: number, adults: number, children: number): number {
  const person = Number(pricePerPerson);
  const child = Number(pricePerChild);
  const adultCount = Number(adults);
  const childCount = Number(children);
  const adultTotal = (Number.isFinite(person) ? person : 0) * (Number.isFinite(adultCount) ? Math.max(0, adultCount) : 0);
  const childTotal = (Number.isFinite(child) ? child : 0) * (Number.isFinite(childCount) ? Math.max(0, childCount) : 0);
  return adultTotal + childTotal;
}

export function quantityBase(unitPrice: number, quantity: number): number {
  const unit = Number(unitPrice);
  const count = Number(quantity);
  const safeUnit = Number.isFinite(unit) ? unit : 0;
  const safeCount = Number.isFinite(count) ? Math.max(1, count) : 1;
  return safeUnit * safeCount;
}
