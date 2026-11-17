/**
 * Acesso seguro ao Web Storage.
 *
 * - Nunca lança exceções para o chamador (modo privado, cota excedida,
 *   storage bloqueado por política do navegador etc.).
 * - Permite injetar uma implementação (útil em testes).
 */

/** Tenta obter o localStorage do ambiente; retorna null se indisponível. */
export function getBrowserStorage() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = '__natalie_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

/**
 * @param {Storage|null} storage
 */
export function createSafeStorage(storage) {
  return Object.freeze({
    available: storage !== null,

    /** @param {string} key @returns {string|null} */
    read(key) {
      if (!storage) return null;
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },

    /** @param {string} key @param {string} value @returns {boolean} */
    write(key, value) {
      if (!storage) return false;
      try {
        storage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },

    /** @param {string} key */
    remove(key) {
      if (!storage) return;
      try {
        storage.removeItem(key);
      } catch {
        /* ignorado: nada a fazer se o storage estiver inacessível */
      }
    },
  });
}

