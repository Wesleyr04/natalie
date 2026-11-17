/**
 * Utilitários de DOM seguros.
 * Conteúdo dinâmico é sempre inserido via `textContent` / atributos —
 * nunca via `innerHTML` — eliminando XSS por injeção de marcação.
 */

/**
 * @template {Element} T
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function qs(selector, root = document) {
  const el = root.querySelector(selector);
  if (!el) throw new Error(`Elemento obrigatório não encontrado: ${selector}`);
  return /** @type {T} */ (el);
}

/**
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element[]}
 */
export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/**
 * Clona o primeiro elemento de um <template>.
 * @param {string} id
 * @returns {HTMLElement}
 */
export function cloneTemplate(id) {
  const tpl = document.getElementById(id);
  if (!(tpl instanceof HTMLTemplateElement)) throw new Error(`Template não encontrado: ${id}`);
  const node = tpl.content.firstElementChild;
  if (!node) throw new Error(`Template vazio: ${id}`);
  return /** @type {HTMLElement} */ (node.cloneNode(true));
}

/**
 * Busca um campo `[data-field="..."]` dentro de um elemento.
 * @param {ParentNode} root
 * @param {string} name
 * @returns {HTMLElement}
 */
export function field(root, name) {
  return qs(`[data-field="${name}"]`, root);
}

/**
 * Define texto com segurança.
 * @param {Element} el
 * @param {unknown} text
 */
export function setText(el, text) {
  const value = text == null ? '' : String(text);
  if (el.textContent !== value) el.textContent = value;
}

/**
 * Cria uma função que só executa após `wait` ms sem novas chamadas.
 * @template {(...args: any[]) => void} F
 * @param {F} fn
 * @param {number} wait
 */
export function debounce(fn, wait) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  return (/** @type {Parameters<F>} */ ...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/** Indica se o usuário prefere movimento reduzido. */
export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

