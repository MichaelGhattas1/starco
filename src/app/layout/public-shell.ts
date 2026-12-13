import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { CartStore } from '../core/cart.store';
import { LocaleService } from '../core/locale.service';
import { NoticeService } from '../core/notice.service';
import { PaperAirplaneHero } from '../shared/paper-airplane-hero';
import { SiteSearch } from '../shared/site-search';

@Component({
  selector: 'app-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PaperAirplaneHero, SiteSearch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-shell.html',
  host: {
    '(document:keydown.escape)': 'closeMenu()',
    '(document:click)': 'closePopovers()',
  },
})
export class PublicShell {
  readonly auth = inject(AuthService);
  readonly cart = inject(CartStore);
  readonly locale = inject(LocaleService);
  readonly notice = inject(NoticeService);
  readonly menuOpen = signal(false);
  readonly accountOpen = signal(false);
  readonly servicesOpen = signal(false);
  readonly servicesActive = signal(false);
  readonly year = new Date().getFullYear();

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    if (sessionStorage.getItem('plaza_expired') === '1') {
      sessionStorage.removeItem('plaza_expired');
      this.notice.error(this.locale.t('session.expired'));
    }
    this.syncServices();
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => this.syncServices());
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const notice = params.get('notice');
      if (notice) {
        this.notice.error(this.locale.phrase(notice));
      }
    });

    const desktop = window.matchMedia('(min-width: 1180px)');
    const closeOnDesktop = () => {
      if (desktop.matches) {
        this.menuOpen.set(false);
      }
    };
    desktop.addEventListener('change', closeOnDesktop);
    inject(DestroyRef).onDestroy(() => desktop.removeEventListener('change', closeOnDesktop));

    effect((onCleanup) => {
      document.body.classList.toggle('menu-lock', this.menuOpen());
      onCleanup(() => document.body.classList.remove('menu-lock'));
    });
  }

  closeMenu(): void {
    this.menuOpen.set(false);
    this.closePopovers();
  }

  closePopovers(): void {
    this.accountOpen.set(false);
    this.servicesOpen.set(false);
  }

  toggleServices(): void {
    const next = !this.servicesOpen();
    this.servicesOpen.set(next);
    if (next) {
      this.accountOpen.set(false);
    }
  }

  toggleAccount(): void {
    const next = !this.accountOpen();
    this.accountOpen.set(next);
    if (next) {
      this.servicesOpen.set(false);
    }
  }

  accountInitial(): string {
    const name = this.auth.name()?.trim();
    return name ? name.charAt(0).toLocaleUpperCase() : 'A';
  }

  private syncServices(): void {
    const match = { paths: 'subset' as const, queryParams: 'ignored' as const, fragment: 'ignored' as const, matrixParams: 'ignored' as const };
    this.servicesActive.set(
      this.router.isActive('/trips', match) ||
      this.router.isActive('/packages', match) ||
      this.router.isActive('/transport', match),
    );
  }

  logout(): void {
    this.auth.logout();
    this.closeMenu();
  }
}
