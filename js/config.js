/**
 * Configurações gerais da loja.
 *
 * IMPORTANTE: todos os valores comerciais abaixo são DEMONSTRATIVOS.
 * Eles existem apenas para exercitar a interface e as regras de cálculo.
 * Antes de qualquer uso real, devem vir de um backend confiável.
 */
export const STORE_CONFIG = Object.freeze({
  storeName: 'Nataliê',
  locale: 'pt-BR',
  currency: 'BRL',

  /** Indica que a vitrine é demonstrativa (exibido na interface). */
  isDemo: true,

  /** Quantidade máxima por item no carrinho (regra demonstrativa). */
  maxQuantityPerItem: 10,

  /** Número máximo de linhas distintas no carrinho (proteção de estado). */
  maxCartLines: 50,

  /** Parcelamento demonstrativo (sem juros, apenas ilustrativo). */
  installments: Object.freeze({
    maxInstallments: 6,
    minInstallmentCents: 5000,
  }),

  /** Tamanho máximo aceito no campo de busca. */
  maxSearchLength: 60,

  /** Tempo (ms) de bloqueio do botão "Adicionar à Sacola" após o clique. */
  addToCartLockMs: 900,

  /** Chaves usadas no localStorage (versionadas). */
  storageKeys: Object.freeze({
    cart: 'natalie:cart:v1',
    theme: 'natalie:theme:v1',
  }),
});

