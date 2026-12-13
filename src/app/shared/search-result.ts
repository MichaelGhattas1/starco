import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrencyService } from '../core/currency.service';
import { SearchHit, highlight } from '../core/search-match';

@Component({
  selector: 'app-search-result',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="search-result"
      [id]="optionId()"
      role="option"
      [attr.aria-selected]="active()"
      [class.is-active]="active()"
      [routerLink]="hit().link"
      [queryParams]="hit().query"
      (click)="picked.emit()"
    >
      @if (hit().image) {
        <img [src]="hit().image" [alt]="hit().title" />
      } @else {
        <span class="search-result-fallback" aria-hidden="true">{{ initial() }}</span>
      }
      <span class="search-result-copy">
        <span class="search-result-title">
          @for (part of parts(hit().title); track $index) {
            @if (part.mark) {
              <mark>{{ part.text }}</mark>
            } @else {
              {{ part.text }}
            }
          }
        </span>
        @if (hit().place || price()) {
          <span class="search-result-meta">
            @if (hit().place) {
              <span>{{ hit().place }}</span>
            }
            @if (price()) {
              <span>{{ price() }}</span>
            }
          </span>
        }
        @if (hit().description) {
          <span class="search-result-text">
            @for (part of parts(hit().description); track $index) {
              @if (part.mark) {
                <mark>{{ part.text }}</mark>
              } @else {
                {{ part.text }}
              }
            }
          </span>
        }
      </span>
    </a>
  `,
})
export class SearchResult {
  private readonly currency = inject(CurrencyService);
  readonly hit = input.required<SearchHit>();
  readonly query = input('');
  readonly active = input(false);
  readonly optionId = input('');
  readonly picked = output<void>();

  parts(value: string) {
    return highlight(value, this.query());
  }

  initial(): string {
    return (this.hit().title.trim().charAt(0) || '•').toLocaleUpperCase();
  }

  price(): string {
    const amount = this.hit().price;
    if (amount == null) {
      return '';
    }
    const shown = this.currency.display(amount);
    const unit = this.hit().priceUnit;
    return unit ? `${shown} ${this.currency.per(unit)}` : shown;
  }
}
