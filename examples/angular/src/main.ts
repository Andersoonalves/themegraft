import { bootstrapApplication } from '@angular/platform-browser';
import { provideThemeGraft } from '@themegraft/angular';
import { App } from './app/app';

bootstrapApplication(App, {
  providers: [
    // Must match the options the anti-flash snippet was generated with (tooling/scripts/build-theme-css.mjs).
    provideThemeGraft({
      themes: ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'],
      defaultTheme: 'minimal',
      defaultMode: 'system',
    }),
  ],
}).catch((err: unknown) => console.error(err));
