/**
 * api/payments/credit-card.js — Endpoint Serverless para pagamento com Cartão via Asaas.
 *
 * POLÍTICA DE SEGURANÇA PCI DSS:
 * A captura de dados brutos de cartão de crédito (PAN e CVV) diretamente no backend
 * foi SUSPENSA PREVENTIVAMENTE por determinação de auditoria de segurança (SAQ D).
 * A liberação do checkout por cartão exige tokenização homologada client-side pelo gateway.
 * O canal oficial e recomendado de pagamento é o Pix (instantâneo e sem escopo PCI).
 */
export default async function handler(req, res) {
  return res.status(403).json({
    ok: false,
    code: 'PCI_DSS_CARD_SUSPENDED',
    error:
      'PAGAMENTO COM CARTÃO BLOQUEADO POR AUDITORIA PCI DSS (SAQ D): A captura direta de dados ' +
      'de cartão no servidor foi desabilitada preventivamente. A liberação está condicionada ' +
      'à homologação de tokenização client-side pelo gateway Asaas. Por favor, utilize o Pix (100% seguro).',
  });
}
