import { provideRouter, withHashLocation } from '@angular/router';
import { bootstrapApplication } from '@angular/platform-browser';
import { THEMEGRAFT_DARK_MODE_SELECTOR, ThemeGraftPreset } from '@themegraft/primeng';
import { providePrimeNG } from 'primeng/config';
import { App } from './app/app';
import { routes } from './app/routes';

bootstrapApplication(App, {
  providers: [
    // Angular Material needs no provider: src/styles.css imports @themegraft/material.
    providePrimeNG({
      theme: {
        preset: ThemeGraftPreset,
        options: { darkModeSelector: THEMEGRAFT_DARK_MODE_SELECTOR },
      },
    }),
    // Hash URLs keep the example servable by any static file server.
    provideRouter(routes, withHashLocation()),
  ],
}).catch((err: unknown) => console.error(err));
