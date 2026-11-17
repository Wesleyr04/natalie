/**
 * Alternância de tema claro/escuro com persistência validada.
 */
import { qs } from './dom.js';

/**
 * @param {ReturnType<import('../persistence/themeRepository.js').createThemeRepository>} repo
 */
export function initTheme(repo) {
  const root = document.documentElement;
  const btn = qs('[data-action="toggle-theme"]');
  const meta = document.querySelector('meta[name="theme-color"]');

  const current = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');

  /** @param {'light'|'dark'} theme */
  function apply(theme) {
    root.dataset.theme = theme;
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
    meta?.setAttribute('content', theme === 'dark' ? '#0c1511' : '#4A0E17');
  }

  apply(repo.load() ?? current());

  btn.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    apply(next);
    repo.save(next);
  });
}

