import {
  Directive,
  ElementRef,
  Input,
  inject,
  type OnChanges,
  type OnDestroy,
} from '@angular/core';
import type { ThemeMode } from '@themegraft/core/runtime';
import { ThemeGraftService } from './themegraft.service.js';

/** `<section [tgScope]="'midnight'">`: this element (and its children) use another theme. */
@Directive({ selector: '[tgScope]' })
export class ThemeGraftScopeDirective implements OnChanges, OnDestroy {
  private readonly element = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private readonly service = inject(ThemeGraftService);

  /** Theme id for this element. */
  @Input({ required: true }) tgScope!: string;
  /** Fixed mode for this scope; omit to follow the page's applied mode. */
  @Input() tgScopeMode?: ThemeMode;

  ngOnChanges(): void {
    this.service.applyScope(this.element, this.tgScope, this.tgScopeMode);
  }

  ngOnDestroy(): void {
    this.service.removeScope(this.element);
  }
}
