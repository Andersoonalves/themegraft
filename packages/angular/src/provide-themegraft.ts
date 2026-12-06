import {
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
  type EnvironmentProviders,
} from '@angular/core';
import { THEMEGRAFT_CONFIG, type ThemeGraftConfig } from './config.js';
import { ThemeGraftService } from './themegraft.service.js';

/**
 * Registers ThemeGraft. The runtime starts with the app, before the first render, and does
 * nothing browser-only on the server. Pair it with the anti-flash snippet in `index.html`.
 */
export function provideThemeGraft(config: ThemeGraftConfig): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: THEMEGRAFT_CONFIG, useValue: config },
    provideAppInitializer(() => {
      inject(ThemeGraftService);
    }),
  ]);
}
