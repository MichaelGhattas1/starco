import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { activityIsTimed, itineraryDirection, parseItinerary } from '../core/itinerary';
import { LocaleService } from '../core/locale.service';

@Component({
  selector: 'app-itinerary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (plan().days.length || plan().highlights.length || plan().intro.length) {
      <section class="itinerary" [attr.dir]="direction()">
        <p class="kicker">{{ locale.t('itinerary.title') }}</p>
        @for (paragraph of plan().intro; track $index) {
          <p class="itinerary-intro">{{ paragraph }}</p>
        }
        <div class="itinerary-days">
          @for (day of plan().days; track $index) {
            <article class="itinerary-day">
              @if (day.number != null) {
                <p class="itinerary-index">
                  <small>{{ locale.t('itinerary.dayLabel') }}</small>
                  {{ day.number }}
                </p>
              }
              <div>
                @if (day.heading) {
                  <h3>{{ day.heading }}</h3>
                }
                @if (day.items.length) {
                  <ul>
                    @for (item of day.items; track $index) {
                      <li>
                        @if (timed(item)) {
                          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></svg>
                        } @else {
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" /><circle cx="12" cy="11" r="2" /></svg>
                        }
                        <span>{{ item }}</span>
                      </li>
                    }
                  </ul>
                }
              </div>
            </article>
          }
        </div>
        @if (plan().highlights.length) {
          <div class="itinerary-highlights">
            <h3>{{ plan().highlightsTitle || locale.t('itinerary.highlights') }}</h3>
            <ul>
              @for (item of plan().highlights; track $index) {
                <li>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.8 7.7 16.5l.8-4.9L5 8.2l4.8-.6L12 3z" /></svg>
                  <span>{{ item }}</span>
                </li>
              }
            </ul>
          </div>
        }
      </section>
    }
  `,
})
export class ItineraryView {
  readonly locale = inject(LocaleService);
  readonly text = input<string | null | undefined>('');
  readonly plan = computed(() => parseItinerary(this.text()));
  readonly direction = computed(() => itineraryDirection(this.text()));
  readonly timed = activityIsTimed;
}
