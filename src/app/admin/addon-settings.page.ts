import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { errorMessage } from '../core/api-error';
import { ApiService } from '../core/api.service';
import { CurrencyService, applyStoredUsd } from '../core/currency.service';
import { LocaleService } from '../core/locale.service';
import { NoticeService } from '../core/notice.service';

@Component({
  selector: 'app-addon-settings-page',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5">
      <p class="kicker">{{ locale.t('admin.desk') }}</p>
      <h1 class="font-display text-5xl">{{ locale.t('addon.title') }}</h1>
      <p class="mt-2 max-w-2xl text-sm text-gold-200/80">{{ locale.t('addon.lead') }}</p>
      @if (updatedAt()) {
        <p class="mt-2 text-sm text-gold-200/70">{{ locale.t('addon.updated', { date: updatedAt() || '' }) }}</p>
      }
    </div>

    @if (loading()) {
      <p role="status">{{ locale.t('fx.usdLoading') }}</p>
    } @else {
      <form class="panel grid max-w-xl gap-5 p-5" [formGroup]="form" (ngSubmit)="save()">
        <fieldset class="grid gap-3">
          <legend class="font-display text-3xl">{{ locale.t('addon.tourGuide') }}</legend>
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="isTourGuideEnabled" />
            {{ locale.t('addon.offer') }}
          </label>
          <label class="field">
            {{ locale.t('addon.price') }}
            @if (pricesReady()) {
              <input type="number" min="0" step="0.01" formControlName="tourGuidePrice" />
            } @else {
              <span>{{ locale.t('fx.usdLoading') }}</span>
            }
          </label>
          @if (pricesReady()) {
            <p class="text-xs text-gold-200/70">{{ currency.usdInputNote(form.controls.tourGuidePrice.value) }}</p>
          }
        </fieldset>
        <fieldset class="grid gap-3">
          <legend class="font-display text-3xl">{{ locale.t('addon.meetAssist') }}</legend>
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="isMeetAndAssistEnabled" />
            {{ locale.t('addon.offer') }}
          </label>
          <label class="field">
            {{ locale.t('addon.price') }}
            @if (pricesReady()) {
              <input type="number" min="0" step="0.01" formControlName="meetAndAssistPrice" />
            } @else {
              <span>{{ locale.t('fx.usdLoading') }}</span>
            }
          </label>
          @if (pricesReady()) {
            <p class="text-xs text-gold-200/70">{{ currency.usdInputNote(form.controls.meetAndAssistPrice.value) }}</p>
          }
        </fieldset>
        @if (error()) {
          <p class="text-red-200" role="alert">{{ error() }}</p>
        }
        <button class="btn btn-gold w-fit" type="submit" [disabled]="saving() || !pricesReady()">
          {{ saving() ? locale.t('action.saving') : locale.t('action.saveChanges') }}
        </button>
      </form>
    }
  `,
})
export class AddonSettingsPage {
  private readonly api = inject(ApiService);
  private readonly notice = inject(NoticeService);
  readonly locale = inject(LocaleService);
  readonly currency = inject(CurrencyService);
  private readonly storedUsd = signal<Record<string, number> | null>(null);
  private readonly priceLoading = signal(true);
  readonly pricesReady = computed(() => this.currency.canUse('USD') && !this.priceLoading());
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly updatedAt = signal<string | null>(null);
  readonly form = inject(FormBuilder).nonNullable.group({
    isTourGuideEnabled: false,
    tourGuidePrice: [0, [Validators.required, Validators.min(0)]],
    isMeetAndAssistEnabled: false,
    meetAndAssistPrice: [0, [Validators.required, Validators.min(0)]],
  });

  constructor() {
    inject(Title).setTitle('Booking add-ons · Admin');
    applyStoredUsd(
      this.currency,
      (values) => this.form.patchValue(values),
      ['tourGuidePrice', 'meetAndAssistPrice'],
      () => this.storedUsd(),
      () => {
        this.storedUsd.set(null);
        this.priceLoading.set(false);
      },
    );
    this.api.bookingAddons().subscribe({
      next: (settings) => {
        this.form.patchValue({
          isTourGuideEnabled: !!settings.isTourGuideEnabled,
          isMeetAndAssistEnabled: !!settings.isMeetAndAssistEnabled,
        });
        this.updatedAt.set(settings.updatedAt ?? null);
        this.storedUsd.set({
          tourGuidePrice: Number(settings.tourGuidePrice) || 0,
          meetAndAssistPrice: Number(settings.meetAndAssistPrice) || 0,
        });
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.priceLoading.set(false);
        this.error.set(errorMessage(error));
      },
    });
  }

  save(): void {
    if (this.form.invalid || !this.pricesReady()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const tourGuidePrice = this.currency.toEgpAmount(value.tourGuidePrice);
    const meetAndAssistPrice = this.currency.toEgpAmount(value.meetAndAssistPrice);
    if (tourGuidePrice == null || meetAndAssistPrice == null) {
      this.error.set(this.locale.t('fx.usdRequired'));
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api
      .updateBookingAddons({
        isTourGuideEnabled: value.isTourGuideEnabled,
        tourGuidePrice,
        isMeetAndAssistEnabled: value.isMeetAndAssistEnabled,
        meetAndAssistPrice,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.notice.success(this.locale.t('addon.saved'));
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(errorMessage(error));
        },
      });
  }
}
