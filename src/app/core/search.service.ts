import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap, throwError } from 'rxjs';
import { errorMessage } from './api-error';
import { ApiService } from './api.service';
import { LocaleService } from './locale.service';
import { AboutUs, Hotel, PlazaEvent, Room, TransportOffer, TravelPackage, Trip } from './models';
import {
  SearchHit,
  SearchRequest,
  SearchSource,
  searchCatalog,
  serviceTypeOptions,
} from './search-match';

export interface SearchTypeOption {
  value: string;
  label: string;
}

export interface SearchOutcome {
  hits: SearchHit[];
  types: SearchTypeOption[];
  partial: boolean;
  failed: boolean;
  message: string | null;
}

interface SearchCatalog extends SearchSource {
  partial: boolean;
  failed: boolean;
  message: string | null;
}

const EMPTY: SearchOutcome = { hits: [], types: [], partial: false, failed: false, message: null };

@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly api = inject(ApiService);
  private readonly locale = inject(LocaleService);
  private ready$: Observable<SearchCatalog> | null = null;
  private loadedAt = 0;

  search(request: SearchRequest): Observable<SearchOutcome> {
    const text = request.text.trim().slice(0, 150);
    if (text.length < 2) {
      return of(EMPTY);
    }
    const priced = request.minPrice != null || request.maxPrice != null;
    return this.load().pipe(
      switchMap((catalog) => {
        const hotels$ = priced
          ? this.api.hotels({ MinPrice: request.minPrice, MaxPrice: request.maxPrice }).pipe(
              map((value) => (Array.isArray(value) ? value : [])),
              catchError((error: unknown) => of({ error: errorMessage(error) })),
            )
          : of(catalog.hotels);
        return hotels$.pipe(map((hotels) => this.outcome(catalog, hotels, { ...request, text })));
      }),
    );
  }

  private outcome(
    catalog: SearchCatalog,
    hotels: Hotel[] | { error: string },
    request: SearchRequest,
  ): SearchOutcome {
    const hotelError = Array.isArray(hotels) ? null : hotels.error;
    const source: SearchSource = {
      ...catalog,
      hotels: Array.isArray(hotels) ? hotels : [],
    };
    const pick = (en: string | null | undefined, ar: string | null | undefined) => this.locale.pick(en, ar);
    return {
      hits: searchCatalog(source, request, pick),
      types: serviceTypeOptions(catalog, pick).map((option) => ({
        value: option.value,
        label: this.typeLabel(option),
      })),
      partial: catalog.partial || hotelError != null,
      failed: catalog.failed,
      message: hotelError ?? catalog.message,
    };
  }

  private typeLabel(option: { value: string; label: string }): string {
    if (option.value === 'single') {
      return this.locale.t('hotel.single');
    }
    if (option.value === 'double') {
      return this.locale.t('hotel.double');
    }
    if (option.value === 'suite') {
      return this.locale.t('hotel.suite');
    }
    return option.label;
  }

  private load(): Observable<SearchCatalog> {
    if (this.ready$ && Date.now() - this.loadedAt < 180_000) {
      return this.ready$;
    }
    const problems: string[] = [];
    const guard = <T>(source: Observable<T>, fallback: T): Observable<T> =>
      source.pipe(
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse)) {
            return throwError(() => error);
          }
          problems.push(errorMessage(error));
          return of(fallback);
        }),
      );
    return forkJoin({
      hotels: guard(this.api.hotels().pipe(map(asList<Hotel>)), []),
      rooms: guard(this.api.rooms().pipe(map(asList<Room>)), []),
      trips: guard(this.api.trips({ IsActive: true }).pipe(map(asList<Trip>)), []),
      transports: guard(this.api.transports({ IsActive: true }).pipe(map(asList<TransportOffer>)), []),
      events: guard(this.api.events({ IsActive: true }).pipe(map(asList<PlazaEvent>)), []),
      packages: guard(this.api.packages({ IsActive: true }).pipe(map(asList<TravelPackage>)), []),
      about: guard(this.api.about(), null as AboutUs | null),
    }).pipe(
      map((source): SearchCatalog => {
        const failed = problems.length >= 7;
        return {
          ...source,
          partial: problems.length > 0 && !failed,
          failed,
          message: problems[0] ?? null,
        };
      }),
      tap((catalog) => {
        if (!catalog.failed) {
          this.ready$ = of(catalog);
          this.loadedAt = Date.now();
        }
      }),
    );
  }
}

function asList<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}
