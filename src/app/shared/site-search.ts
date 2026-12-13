import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, filter, of, switchMap, timer } from 'rxjs';
import { LocaleService } from '../core/locale.service';
import { I18nKey } from '../core/i18n';
import { SearchService } from '../core/search.service';
import { SearchCategory, SearchHit, groupHits } from '../core/search-match';
import { SearchResult } from './search-result';

type SearchRow = { kind: 'hit'; hit: SearchHit } | { kind: 'all' };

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
  selector: 'app-site-search',
  imports: [RouterLink, SearchResult],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form role="search" (submit)="submit($event)">
      <div class="site-search-field" [class.is-loading]="loading()">
        <svg class="site-search-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16.5 20 20.5" />
        </svg>
        <input
          #field
          type="search"
          [value]="term()"
          [attr.placeholder]="locale.t('search.placeholder')"
          [attr.aria-label]="locale.t('search.label')"
          role="combobox"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          [attr.aria-expanded]="open()"
          aria-controls="site-search-panel"
          aria-autocomplete="list"
          [attr.aria-activedescendant]="activeId()"
          (input)="onInput($event)"
          (focus)="onFocus()"
          (keydown)="onKey($event)"
        />
        @if (term()) {
          <button type="button" class="site-search-clear" [attr.aria-label]="locale.t('search.clear')" (click)="clear()">×</button>
        }
        <button type="submit" class="site-search-go">{{ locale.t('search.go') }}</button>
      </div>
      @if (open()) {
        <div id="site-search-panel" class="site-search-panel" role="listbox" [attr.aria-label]="locale.t('search.results')" (mousedown)="$event.preventDefault()">
          @if (term().trim().length < 2) {
            <p class="site-search-note">{{ locale.t('search.keepTyping') }}</p>
          } @else if (loading() && !rows().length) {
            <p class="site-search-note" role="status">{{ locale.t('search.loading') }}</p>
          } @else if (failed()) {
            <p class="site-search-note" role="alert">{{ locale.t('search.failed') }}</p>
          } @else if (!rows().length) {
            <p class="site-search-note">{{ locale.t('search.empty', { q: term().trim() }) }}</p>
          } @else {
            @if (loading()) {
              <p class="site-search-note" role="status">{{ locale.t('search.loading') }}</p>
            }
            @if (partial()) {
              <p class="site-search-note">{{ locale.t('search.partial') }}</p>
            }
            @for (row of rows(); track trackRow(row); let index = $index) {
              @if (row.kind === 'hit') {
                @if (heading(index)) {
                  <p class="site-search-group">{{ categoryLabel(row.hit.category) }}</p>
                }
                <app-search-result
                  [hit]="row.hit"
                  [query]="term()"
                  [active]="active() === index"
                  [optionId]="'site-search-option-' + index"
                  (picked)="open.set(false)"
                />
              } @else {
                <a
                  [id]="'site-search-option-' + index"
                  class="site-search-all"
                  role="option"
                  [attr.aria-selected]="active() === index"
                  [class.is-active]="active() === index"
                  routerLink="/search"
                  [queryParams]="{ q: term().trim() }"
                  (click)="open.set(false)"
                >
                  {{ locale.t('search.viewAll') }}
                </a>
              }
            }
          }
        </div>
      }
    </form>
  `,
})
export class SiteSearch {
  readonly locale = inject(LocaleService);
  private readonly search = inject(SearchService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly queries = new Subject<void>();

  readonly engaged = output<void>();
  readonly term = signal('');
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly partial = signal(false);
  readonly hits = signal<SearchHit[]>([]);
  readonly active = signal(-1);

  readonly rows = computed<SearchRow[]>(() => {
    const list: SearchRow[] = [];
    for (const group of groupHits(this.hits())) {
      group.hits.slice(0, 3).forEach((hit) => list.push({ kind: 'hit', hit }));
    }
    if (list.length) {
      list.push({ kind: 'all' });
    }
    return list;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    const onDocument = (event: MouseEvent) => {
      if (!this.host.nativeElement.contains(event.target as Node)) {
        this.open.set(false);
      }
    };
    document.addEventListener('click', onDocument);
    destroyRef.onDestroy(() => {
      document.removeEventListener('click', onDocument);
    });

    this.queries.pipe(
      switchMap(() => {
        const text = this.term().trim();
        if (text.length < 2) {
          return of(null);
        }
        return timer(280).pipe(switchMap(() => this.run(text)));
      }),
      takeUntilDestroyed(),
    ).subscribe((outcome) => {
      if (!outcome) {
        this.loading.set(false);
        this.failed.set(false);
        this.partial.set(false);
        this.hits.set([]);
        this.active.set(-1);
        return;
      }
      this.loading.set(false);
      this.failed.set(outcome.failed);
      this.partial.set(outcome.partial);
      this.hits.set(outcome.hits);
      this.active.set(-1);
    });

    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.open.set(false);
      const query = this.router.parseUrl(this.router.url).queryParams['q'];
      const field = this.field()?.nativeElement;
      if (typeof query === 'string' && document.activeElement !== field) {
        this.term.set(query);
      }
    });
  }

  activeId(): string | null {
    return this.active() >= 0 ? `site-search-option-${this.active()}` : null;
  }

  categoryLabel(category: SearchCategory): string {
    return this.locale.t(CATEGORY_KEY[category]);
  }

  heading(index: number): boolean {
    const row = this.rows()[index];
    const previous = this.rows()[index - 1];
    return !!row && row.kind === 'hit' && (!previous || previous.kind !== 'hit' || previous.hit.category !== row.hit.category);
  }

  trackRow(row: SearchRow): string {
    return row.kind === 'hit' ? row.hit.id : 'all';
  }

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.term.set(value);
    this.open.set(true);
    this.failed.set(false);
    this.partial.set(false);
    this.active.set(-1);
    this.hits.set([]);
    this.loading.set(value.trim().length >= 2);
    this.queries.next();
  }

  onFocus(): void {
    this.open.set(true);
    this.engaged.emit();
    this.queries.next();
  }

  clear(): void {
    this.term.set('');
    this.hits.set([]);
    this.active.set(-1);
    this.loading.set(false);
    this.failed.set(false);
    this.partial.set(false);
    this.queries.next();
    this.field()?.nativeElement.focus();
  }

  submit(event?: Event): void {
    event?.preventDefault();
    const row = this.rows()[this.active()];
    if (row && this.open()) {
      this.follow(row);
      return;
    }
    const q = this.term().trim();
    if (q.length < 2) {
      return;
    }
    this.open.set(false);
    void this.router.navigate(['/search'], { queryParams: { q } });
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.open.set(false);
      return;
    }
    const rows = this.rows();
    if (!this.open() || !rows.length) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.update((index) => (index + 1) % rows.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((index) => (index <= 0 ? rows.length - 1 : index - 1));
    } else if (event.key === 'Enter' && this.active() >= 0) {
      event.preventDefault();
      const row = rows[this.active()];
      if (row) {
        this.follow(row);
      }
    }
  }

  private follow(row: SearchRow): void {
    this.open.set(false);
    if (row.kind === 'all') {
      void this.router.navigate(['/search'], { queryParams: { q: this.term().trim() } });
      return;
    }
    void this.router.navigate(row.hit.link, { queryParams: row.hit.query ?? undefined });
  }

  private run(text: string) {
    if (text.length < 2 || text !== this.term().trim()) {
      return of(null);
    }
    this.loading.set(true);
    return this.search.search({
      text,
      category: 'all',
      destination: '',
      minPrice: null,
      maxPrice: null,
      serviceType: '',
      availableOnly: false,
    }).pipe(catchError(() => of({ hits: [], types: [], partial: false, failed: true, message: null })));
  }
}
