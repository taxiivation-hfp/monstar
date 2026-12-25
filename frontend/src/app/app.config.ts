import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  APP_INITIALIZER,
  ApplicationConfig,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import {
  PreloadAllModules,
  provideRouter,
  withEnabledBlockingInitialNavigation,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withPreloading,
} from '@angular/router';
import { catchError, of } from 'rxjs';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { theme } from './primeng-theme';
import { authInterceptor } from '@features/users/auth.interceptor';
import { csrfInterceptor } from '@shared/csrf.interceptor';
import { navigationErrorHandler } from '@shared/navigation-error.handler';
import { UserService } from '@features/users/user.service';

function initializeAuth(userService: UserService) {
  return () =>
    userService.validateSession().pipe(
      catchError(() => of(null)) // Silently fail if not logged in
    );
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
      withNavigationErrorHandler(navigationErrorHandler),
      // Downloads the page alongside the sign-in check, not after it
      withEnabledBlockingInitialNavigation(),
      // Then downloads the other pages, so the next click doesn't wait
      withPreloading(PreloadAllModules)
    ),
    provideHttpClient(withInterceptors([csrfInterceptor, authInterceptor])),
    provideAnimations(),
    providePrimeNG({
      ripple: true,
      theme: {
        preset: theme,
        options: {
          darkModeSelector: '.dark',
          cssLayer: { name: 'primeng', order: 'bootstrap, primeng, primeflex' },
        },
      },
    }),
    {
      provide: APP_INITIALIZER,
      useFactory: initializeAuth,
      deps: [UserService],
      multi: true,
    },
  ],
};
