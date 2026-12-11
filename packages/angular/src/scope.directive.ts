import {
  Directive,
  ElementRef,
  Input,
  inject,
  type OnChanges,
  type OnDestroy,
} from '@angular/core';
import {
  AXIS_NAMES,
  axisAttribute,
  sanitizeAxes,
  type AxisSelection,
  type ThemeMode,
} from '@themegraft/core/runtime';
import { ThemeGraftService } from './themegraft.service';

/** `<section [tgScope]="'midnight'">`: this element (and its children) use another theme. */
@Directive({ selector: '[tgScope]' })
export class ThemeGraftScopeDirective implements OnChanges, OnDestroy {
  private readonly element = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private readonly service = inject(ThemeGraftService);

  /** Theme id for this element. */
  @Input({ required: true }) tgScope!: string;
  /** Fixed mode for this scope; omit to follow the page's applied mode. */
  @Input() tgScopeMode?: ThemeMode;
  /** Customization axes for this scope only (ADR 0021), e.g. `{ density: 'compact' }`. */
  @Input() tgScopeAxes?: AxisSelection;

  ngOnChanges(): void {
    this.service.applyScope(this.element, this.tgScope, this.tgScopeMode);
    this.setAxes(sanitizeAxes(this.tgScopeAxes ?? {}));
  }

  ngOnDestroy(): void {
    this.service.removeScope(this.element);
    this.setAxes({});
  }

  private setAxes(axes: AxisSelection): void {
    for (const axis of AXIS_NAMES) {
      const value = axes[axis];
      if (value) this.element.setAttribute(axisAttribute(axis), value);
      else this.element.removeAttribute(axisAttribute(axis));
    }
  }
}
