// Initialises Angular's TestBed (JIT) for Vitest. Import it first in every TestBed test.
import '@angular/compiler';
import { afterEach, beforeEach } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

// Angular 20 still defaults to zone.js in TestBed; 21+ is zoneless by default. Be explicit for all.
beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {
  teardown: { destroyAfterEach: true },
});

// Vitest globals are off, so Angular cannot register its own per-test reset.
afterEach(() => getTestBed().resetTestingModule());
