import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import { SearchService, SearchTypeOption } from '../core/search.service';
import { LocaleService } from '../core/locale.service';
import { CurrencyService } from '../core/currency.service';
import { I18nKey } from '../core/i18n';
import { SearchCategory, SearchHit, groupHits } from '../core/search-match';
import { SearchResult } from '../shared/search-result';

const CATEGORY_KEY: Record<SearchCategory, I18nKey> = {
  hotel: 'nav.hotels',
  room: 'search.rooms',
  destination: 'admin.destinations',
  trip: 'nav.trips',
  package: 'nav.offers',
  event: 'nav.events',
  transport: 'nav.transport',
  about: 'nav.about',
};

@Component({
  selector: 'app-search-page',
  imports: [SearchResult],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6">
      <p class="kicker">{{ locale.t('search.label') }}</p>
      <h1 class="font-display text-5xl">{{ locale.t('search.results') }}</h1>
    </div>
    <form class="panel filters mb-6 p-4" (submit)="applyText($event)">
      <label class="field">
        {{ locale.t('search.label') }}
        <input [value]="q()" (input)="q.set(inputValue($event))" />
      </label>
      <label class="field">
        {{ locale.t('search.category') }}
        <select [value]="category()" (change)="setParam('category', inputValue($event))">
          <option value="">{{ locale.t('search.allCategories') }}</option>
          @for (item of categories; track item) {
            <option [value]="item">{{ categoryLabel(item) }}</option>
          }
        </select>
      </label>
      <label class="field">
        {{ locale.t('search.destination') }}
        <input [value]="destination()" (input)="destination.set(inputValue($event))" />
      </label>
      <label class="field">
        {{ locale.t('field.minPrice', { code: currency.base }) }}
        <input type="number" min="0" step="0.01" [value]="minPrice()" (input)="minPrice.set(inputValue($event))" />
      </label>
      <label class="field">
        {{ locale.t('field.maxPrice', { code: currency.base }) }}
        <input type="number" min="0" step="0.01" [value]="maxPrice()" (input)="maxPrice.set(inputValue($event))" />
      </label>
      <label class="field">
        {{ locale.t('search.type') }}
        <select [value]="serviceType()" (change)="setParam('type', inputValue($event))">
          <option value="">{{ locale.t('search.allTypes') }}</option>
          @for (item of types(); track item.value) {
            <option [value]="item.value">{{ item.label }}</option>
          }
        </select>
      </label>
      <label class="search-check">
        <input type="checkbox" [checked]="availableOnly()" (change)="setAvailable($event)" />
        {{ locale.t('search.available') }}
      </label>
      <div class="span-all flex flex-wrap gap-2">
        <button class="btn btn-gold" type="submit">{{ locale.t('action.search') }}</button>
        @if (filtered()) {
          <button class="btn btn-line" type="button" (click)="reset()">{{ locale.t('search.reset') }}</button>
        }
      </div>
    </form>

    @if (q().trim().length < 2) {
      <p>{{ locale.t('search.keepTyping') }}</p>
    } @else if (loading()) {
      <p role="status">{{ locale.t('search.loading') }}</p>
    } @else if (failed()) {
      <p class="text-red-200" role="alert">{{ locale.t('search.failed') }}</p>
    } @else if (!hits().length) {
      <p>{{ locale.t('search.empty', { q: q().trim() }) }}</p>
    } @else {
      @if (partial()) {
        <p class="mb-4 text-sm text-gold-300">{{ locale.t('search.partial') }}</p>
      }
      <p class="mb-4 text-sm text-gold-200/80" role="status">{{ locale.t('search.found', { n: hits().length }) }}</p>
      <div class="grid gap-8">
        @for (group of groups(); track group.category) {
          <section>
            <h2 class="font-display text-3xl">{{ categoryLabel(group.category) }}</h2>
            <div class="panel mt-3 grid gap-1 p-2">
              @for (hit of group.hits.slice(0, limit()); track hit.id) {
                <app-search-result [hit]="hit" [query]="q()" />
              }
            </div>
          </section>
        }
      </div>
      @if (hasMore()) {
        <button type="button" class="btn btn-line mt-6" (click)="limit.update((value) => value + 6)">{{ locale.t('search.more') }}</button>
      }
    }
  `,
})
export class SearchPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly search = inject(SearchService);
  readonly locale = inject(LocaleService);
  readonly currency = inject(CurrencyService);
  readonly categories = Object.keys(CATEGORY_KEY) as SearchCategory[];
  readonly q = signal('');
  readonly category = signal<SearchCategory | ''>('');
  readonly destination = signal('');
  readonly minPrice = signal('');
  readonly maxPrice = signal('');
  readonly serviceType = signal('');
  readonly availableOnly = signal(false);
  readonly hits = signal<SearchHit[]>([]);
  readonly types = signal<SearchTypeOption[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly partial = signal(false);
  readonly limit = signal(6);
  readonly groups = computed(() => groupHits(this.hits()));
  readonly filtered = computed(() =>
    Boolean(this.category() || this.destination().trim() || this.minPrice().trim() || this.maxPrice().trim() || this.serviceType() || this.availableOnly()),
  );
  readonly hasMore = computed(() => this.groups().some((group) => group.hits.length > this.limit()));

  constructor() {
    inject(Title).setTitle('Search · Plaza Inn');
    combineLatest([this.route.queryParamMap, toObservable(this.locale.lang)]).pipe(
      switchMap(([params]) => {
        this.applyParams(params);
        const text = this.q().trim();
        if (text.length < 2) {
          this.loading.set(false);
          this.failed.set(false);
          this.hits.set([]);
          return of(null);
        }
        this.loading.set(true);
        this.failed.set(false);
        return this.search.search({
          text,
          category: this.category() || 'all',
          destination: this.destination().trim(),
          minPrice: numberOrNull(this.minPrice()),
          maxPrice: numberOrNull(this.maxPrice()),
          serviceType: this.serviceType(),
          availableOnly: this.availableOnly(),
        }).pipe(catchError(() => of({ hits: [], types: [], partial: false, failed: true, message: null })));
      }),
      takeUntilDestroyed(),
    ).subscribe((outcome) => {
      if (!outcome) {
        return;
      }
      this.hits.set(outcome.hits);
      this.types.set(outcome.types);
      this.partial.set(outcome.partial);
      this.failed.set(outcome.failed);
      this.loading.set(false);
    });
  }

  private applyParams(params: ParamMap): void {
    this.q.set(params.get('q') ?? '');
    this.category.set(this.readCategory(params.get('category')));
    this.destination.set(params.get('destination') ?? '');
    this.minPrice.set(params.get('min') ?? '');
    this.maxPrice.set(params.get('max') ?? '');
    this.serviceType.set(params.get('type') ?? '');
    this.availableOnly.set(params.get('available') === '1');
    this.limit.set(6);
  }

  categoryLabel(category: SearchCategory): string {
    return this.locale.t(CATEGORY_KEY[category]);
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setParam(key: 'category' | 'type', value: string): void {
    if (key === 'category') {
      this.category.set(this.readCategory(value));
    } else {
      this.serviceType.set(value);
    }
    this.publish();
  }

  setAvailable(event: Event): void {
    this.availableOnly.set((event.target as HTMLInputElement).checked);
    this.publish();
  }

  applyText(event?: Event): void {
    event?.preventDefault();
    this.publish();
  }

  reset(): void {
    this.category.set('');
    this.destination.set('');
    this.minPrice.set('');
    this.maxPrice.set('');
    this.serviceType.set('');
    this.availableOnly.set(false);
    this.publish();
  }

  private publish(): void {
    const queryParams: Record<string, string> = {};
    const q = this.q().trim();
    if (q) {
      queryParams['q'] = q;
    }
    if (this.category()) {
      queryParams['category'] = this.category();
    }
    if (this.destination().trim()) {
      queryParams['destination'] = this.destination().trim();
    }
    if (this.minPrice().trim()) {
      queryParams['min'] = this.minPrice().trim();
    }
    if (this.maxPrice().trim()) {
      queryParams['max'] = this.maxPrice().trim();
    }
    if (this.serviceType()) {
      queryParams['type'] = this.serviceType();
    }
    if (this.availableOnly()) {
      queryParams['available'] = '1';
    }
    void this.router.navigate(['/search'], { queryParams });
  }

  private readCategory(value: string | null): SearchCategory | '' {
    if (value && value in CATEGORY_KEY) {
      return value as SearchCategory;
    }
    return '';
  }
}

function numberOrNull(value: string): number | null {
  if (!value.trim()) {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}
