// Initialises Angular's TestBed (JIT) for Vitest. Import it first in every TestBed test.
import '@angular/compiler';
import { afterEach } from 'vitest';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {
  teardown: { destroyAfterEach: true },
});

// Vitest globals are off, so Angular cannot register its own per-test reset.
afterEach(() => getTestBed().resetTestingModule());
