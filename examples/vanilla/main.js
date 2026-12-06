import { createRuntime } from '@themegraft/core/runtime';
import '../shared/demo.css';

const THEMES = ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'];
const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', defaultMode: 'system' });

const select = document.querySelector('#theme-select');
const state = document.querySelector('[data-testid="state"]');
const modeButtons = document.querySelectorAll('[data-mode]');

for (const id of THEMES) select.append(new Option(id, id));
select.addEventListener('change', () => runtime.setTheme(select.value));
for (const button of modeButtons) {
  button.addEventListener('click', () => runtime.setMode(button.dataset.mode));
}

function render({ theme, mode, resolvedMode }) {
  select.value = theme;
  for (const button of modeButtons)
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  state.textContent = `${theme} / ${mode} / ${resolvedMode}`;
}
runtime.subscribe(render);
render({
  theme: runtime.getTheme(),
  mode: runtime.getMode(),
  resolvedMode: runtime.getResolvedMode(),
});

runtime.applyScope(document.querySelector('#scope-card'), 'enterprise');
