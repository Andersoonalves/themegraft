import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  Input,
  inject,
} from '@angular/core';
// Defines <tg-theme-picker> in the browser; a no-op on the server.
import '@themegraft/core/picker';
import type { PickerLabelsInput } from '@themegraft/core/picker';
import { THEMEGRAFT_CONFIG } from './config';
import { ThemeGraftService } from './themegraft.service';

/**
 * `<themegraft-theme-picker />`: the complete end-user picker (ADRs 0018, 0025) — theme,
 * light/dark/system, brand colour and its options, grouped "Customize" axes with the sidebar
 * colour, share code/link, preview, undo/redo, saved looks and reset all. Wraps the
 * framework-free `<tg-theme-picker>` element and drives it with `ThemeGraftService`, so the
 * service's signals follow every pick.
 */
@Component({
  selector: 'themegraft-theme-picker',
  template: `<tg-theme-picker
    [attr.axes]="axes ?? null"
    [attr.locale]="locale ?? null"
    [attr.url-param]="urlParam"
    [labels]="labels"
    [controller]="controller"
  />`,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeGraftPickerComponent {
  /** Axes offered under "Customize" (`'density button nav'`); `'none'` hides it. Default all. */
  @Input() axes?: string;
  /** Built-in text: `'en'` (default) or `'pt-BR'`. Default: the page's `<html lang>`. */
  @Input() locale?: string;
  /** Any strings to override, merged over the locale (e.g. `{ theme: 'Look' }`). */
  @Input() labels?: PickerLabelsInput;
  protected readonly controller = inject(ThemeGraftService).pickerController();
  /** "Copy link" uses the configured `urlParam` (default `tg`). */
  protected readonly urlParam = inject(THEMEGRAFT_CONFIG).urlParam ?? 'tg';
}
