import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api-error';
import { ApiService } from '../core/api.service';
import { PAYMENT_CURRENCY, CurrencyService } from '../core/currency.service';
import { UNPAID_KEY, UnpaidStay } from '../core/cart.store';
import { LocaleService } from '../core/locale.service';
import { BookingResult } from '../core/models';

@Component({
  selector: 'app-payment-result-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-result.page.html',
})
export class PaymentResultPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  readonly locale = inject(LocaleService);
  readonly currency = inject(CurrencyService);
  readonly loading = signal(false);
  readonly booking = signal<BookingResult | null>(null);
  readonly message = signal('');
  readonly detail = signal('');
  readonly paymentRef = signal(this.params.get('paymentRef') ?? this.params.get('merchant_order_id') ?? '');
  readonly unpaid = signal<UnpaidStay[]>(readUnpaid());

  constructor() {
    inject(Title).setTitle('Payment · Plaza Inn');
    this.message.set(this.locale.t('pay.needRef'));
    const bookingId = this.params.get('bookingId');
    if (bookingId) {
      this.api.booking(bookingId).subscribe({
        next: (booking) => this.booking.set(booking),
        error: () => this.booking.set(null),
      });
    }
    const orderId = this.params.get('order') ?? this.params.get('id') ?? this.paymentRef();
    if (orderId) {
      this.paymentRef.set(orderId);
      this.check(orderId);
    }
  }

  onRef(event: Event): void {
    this.paymentRef.set((event.target as HTMLInputElement).value);
  }

  payStay(stay: UnpaidStay): void {
    if (!stay.phone) {
      this.message.set(this.locale.t('pay.missingPhone'));
      return;
    }
    this.loading.set(true);
    this.api
      .createPayment({
        encodedBookingId: stay.encodedId,
        amountCents: Math.round(Number(stay.totalPrice) * 100),
        currency: PAYMENT_CURRENCY,
        billingData: {
          name: stay.name,
          email: stay.email,
          phone: stay.phone,
        },
        items: [],
      })
      .subscribe({
        next: (payload) => {
          const url = paymentLink(payload);
          const rest = this.unpaid().filter((item) => item.encodedId !== stay.encodedId);
          sessionStorage.setItem(UNPAID_KEY, JSON.stringify(rest));
          this.unpaid.set(rest);
          if (url) {
            window.location.href = url;
            return;
          }
          this.loading.set(false);
          void this.router.navigate(['/payment/result'], { queryParams: { bookingId: stay.encodedId } });
        },
        error: (error) => {
          this.loading.set(false);
          this.message.set(errorMessage(error));
        },
      });
  }

  confirm(): void {
    const paymentRef = this.paymentRef().trim();
    if (!paymentRef) {
      this.message.set(this.locale.t('pay.enterRef'));
      return;
    }
    this.check(paymentRef);
  }

  private check(orderId: string): void {
    this.loading.set(true);
    this.api.checkOrder(orderId).subscribe({
      next: (result) => {
        this.loading.set(false);
        this.message.set(this.locale.t('pay.orderStatus'));
        this.detail.set(typeof result === 'string' ? result : JSON.stringify(result));
      },
      error: (error) => {
        this.loading.set(false);
        this.message.set(errorMessage(error));
      },
    });
  }
}

function readUnpaid(): UnpaidStay[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(UNPAID_KEY) ?? '[]') as UnpaidStay[];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.encodedId) : [];
  } catch {
    return [];
  }
}

function paymentLink(payload: unknown): string | null {
  if (typeof payload === 'string') {
    const value = payload.trim().replace(/^"|"$/g, '');
    return /^https?:\/\//i.test(value) ? value : null;
  }
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const record = payload as Record<string, unknown>;
  for (const key of ['url', 'paymentUrl', 'iframeUrl', 'redirectUrl', 'link', 'paymentLink']) {
    const value = record[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
      return value;
    }
  }
  if ('data' in record) {
    return paymentLink(record['data']);
  }
  return null;
}
