/**
 * Preferência de tema (claro/escuro). Apenas valores conhecidos são aceitos.
 */
const ALLOWED = new Set(['light', 'dark']);

/**
 * @param {ReturnType<import('./safeStorage.js').createSafeStorage>} storage
 * @param {string} key
 */
export function createThemeRepository(storage, key) {
  return Object.freeze({
    /** @returns {'light'|'dark'|null} */
    load() {
      const value = storage.read(key);
      return value !== null && ALLOWED.has(value) ? /** @type {'light'|'dark'} */ (value) : null;
    },
    /** @param {'light'|'dark'} theme */
    save(theme) {
      if (ALLOWED.has(theme)) storage.write(key, theme);
    },
  });
}

