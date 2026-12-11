import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  Input,
  inject,
} from '@angular/core';
// Defines <tg-theme-picker> in the browser; a no-op on the server.
import '@themegraft/core/picker';
import { ThemeGraftService } from './themegraft.service';

/**
 * `<themegraft-theme-picker />`: lets the end user pick the theme, light/dark/system and a brand
 * colour, plus a "Customize" section with one choice per axis (ADR 0021). Wraps the framework-free `<tg-theme-picker>` element and drives it with
 * `ThemeGraftService`, so the service's signals follow every pick (ADR 0018).
 */
@Component({
  selector: 'themegraft-theme-picker',
  template: '<tg-theme-picker [attr.axes]="axes ?? null" [controller]="controller" />',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeGraftPickerComponent {
  /** Axes offered under "Customize" (`'density button nav'`); `'none'` hides it. Default all. */
  @Input() axes?: string;
  protected readonly controller = inject(ThemeGraftService).pickerController();
}
