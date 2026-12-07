# @themegraft/tailwind

[ThemeGraft](https://github.com/Andersoonalves/themegraft) for Tailwind CSS v4: utilities such as `bg-primary`, `rounded-md` and `font-heading` follow the active ThemeGraft theme and mode, with no rebuild. Pre-alpha.

```sh
npm install @themegraft/core @themegraft/tailwind tailwindcss
```

```css
@import 'tailwindcss';
@import '@themegraft/tailwind';
```

```html
<button class="rounded-md bg-primary px-tg-4 py-tg-2 text-primary-foreground">Save</button>
```

- Colors: `background`, `foreground`, `surface(-foreground)`, `muted(-foreground)`, `border`, `primary(-foreground)`, `danger(-foreground)`, `focus-ring`, `accent`, `success`, `warning`.
- Fonts `font-sans|heading|mono`, sizes `text-sm|base|md|lg|xl|2xl`, radius `rounded-sm|md|lg|xl`, shadows `shadow-sm|md|lg`, spacing `*-tg-1` … `*-tg-8`.
- `dark:` follows `data-tg-mode`. Utilities emit `var(--tg-*)`, so scoped themes work.
- Guide: [Tailwind CSS](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/tailwind.md).

## License

MIT
