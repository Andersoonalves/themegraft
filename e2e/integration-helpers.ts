import { expect, type Locator, type Page } from '@playwright/test';

/** Computed value of a CSS property on the first element a locator matches. */
export const computed = (locator: Locator, property: string) =>
  locator.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

/**
 * What a CSS value resolves to on `<html>` right now, e.g. `var(--tg-color-primary)` as
 * `rgb(...)`: a probe element turns token references into the computed form the browser uses.
 */
export const resolved = (page: Page, property: string, value: string, scope = 'body') =>
  page.evaluate(
    ([p, v, s]) => {
      const probe = document.createElement('div');
      probe.style.setProperty(p as string, v as string);
      probe.style.transition = 'none';
      (document.querySelector(s as string) as Element).append(probe);
      const out = getComputedStyle(probe).getPropertyValue(p as string);
      probe.remove();
      return out;
    },
    [property, value, scope],
  );

/** Opens the page with a theme and mode already chosen (as the runtime would persist them). */
export async function open(page: Page, url: string, theme: string, mode: string): Promise<void> {
  await page.goto(url);
  await page.evaluate(
    ([t, m]) => {
      localStorage.setItem('tg:theme', t as string);
      localStorage.setItem('tg:mode', m as string);
    },
    [theme, mode],
  );
  await page.reload();
  await expect(page.getByTestId('state')).toContainText(`${theme} / ${mode}`);
}

/** Waits until a component's computed style equals the token value (transitions settle). */
export async function expectFollows(
  page: Page,
  locator: Locator,
  property: string,
  token: string,
): Promise<void> {
  const expected = await resolved(page, property, token);
  await expect.poll(() => computed(locator, property)).toBe(expected);
}
