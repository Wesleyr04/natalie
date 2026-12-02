/**
 * legalModal — Exibição das páginas institucionais e políticas legais em <dialog> nativo.
 *
 * Conteúdo em conformidade estrita com LGPD (Lei nº 13.709/2018) e CDC (Lei nº 8.078/1990).
 * Dados ausentes explicitamente demarcados com marcadores elegantes.
 */
import { qs, setText } from './dom.js';

const LEGAL_CONTENTS = Object.freeze({
  sobre: Object.freeze({
    title: 'Sobre a Nataliê',
    subtitle: 'Nossa história e propósito',
    content: `
      <p class="legal__lead">"A Nataliê nasceu para tornar o Natal ainda mais especial. Reunimos produtos e elementos decorativos para transformar ambientes, celebrar encontros e criar momentos memoráveis. Nosso propósito é levar o encanto do Natal a cada detalhe."</p>
      
      <h3>Curadoria & Acolhimento</h3>
      <p>Acreditamos que a decoração de Natal vai muito além da estética: ela constrói a atmosfera onde memórias familiares são criadas e compartilhadas. Cada árvore, arranjo e ornamento de nossa coleção é selecionado com olhar cuidadoso para harmonia, acabamento refinado e durabilidade.</p>

      <h3>Nossa Proposta Comercial</h3>
      <p>Trabalhamos para oferecer uma experiência de compra transparente, acolhedora e confiável, valorizando a pontualidade na entrega e a fidelidade nas descrições de cada item.</p>

      <div class="legal__box">
        <h4>Dados Cadastrais da Loja</h4>
        <dl class="legal__dl">
          <div><dt>Razão Social:</dt><dd>Nataliê</dd></div>
          <div><dt>CNPJ:</dt><dd>52.440.583/0001-75</dd></div>
          <div><dt>Endereço:</dt><dd>[PENDENTE: Informar Endereço Físico]</dd></div>
          <div><dt>Atendimento:</dt><dd><a href="mailto:natalie.loja@gmail.com">natalie.loja@gmail.com</a> · <a href="tel:+5517988006008">(17) 98800-6008</a></dd></div>
        </dl>
      </div>
    `,
  }),

  compromissos: Object.freeze({
    title: 'Nossos Compromissos',
    subtitle: 'Os 5 pilares fundamentais da Nataliê',
    content: `
      <p class="legal__lead">Pautamos nossa operação em cinco princípios inegociáveis para garantir respeito e transparência a cada cliente:</p>

      <ol class="legal__list">
        <li>
          <strong>1. Organização e clareza nas informações dos produtos:</strong>
          Descrições técnicas precisas, fotos fiéis, dimensões e materiais reais informados sem exageros ou dados fictícios.
        </li>
        <li>
          <strong>2. Transparência nas condições comerciais:</strong>
          Preços claros em moeda nacional (BRL), simulação de frete transparente sem cobranças ocultas e regras de parcelamento objetivas.
        </li>
        <li>
          <strong>3. Facilidade de navegação e compra:</strong>
          Interface leve, acessível, sem anúncios intrusivos ou armadilhas visuais, desenvolvida com tecnologia moderna e estável.
        </li>
        <li>
          <strong>4. Atenção à experiência de entrega:</strong>
          Cuidado rigoroso no acondicionamento de produtos delicados e acompanhamento claro das etapas do envio até a sua casa.
        </li>
        <li>
          <strong>5. Compromisso com uma experiência de compra confiável:</strong>
          Atendimento cordial, respeito rigoroso ao Código de Defesa do Consumidor e à privacidade dos seus dados.
        </li>
      </ol>
      <p class="muted small">Não utilizamos selos ou certificações fictícias. Nossos compromissos são sustentados por práticas operacionais reais.</p>
    `,
  }),

  privacidade: Object.freeze({
    title: 'Política de Privacidade',
    subtitle: 'Conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD)',
    content: `
      <p class="legal__lead">A Nataliê valoriza e respeita a privacidade de seus visitantes e clientes. Esta política esclarece de forma transparente como os dados são tratados nesta aplicação.</p>

      <h3>1. Coleta e Finalidade dos Dados</h3>
      <p>Coletamos exclusivamente os dados necessários para o funcionamento técnico da loja e o processamento de pedidos:</p>
      <ul>
        <li><strong>Dados de Sessão e Sacola:</strong> O conteúdo da sua sacola e sua preferência de tema (claro/escuro) são armazenados localmente no seu próprio navegador através do recurso <code>localStorage</code>, sem envio para servidores de rastreamento externos.</li>
        <li><strong>Consulta de Frete:</strong> O CEP digitado é utilizado unicamente para cálculo estimativo de prazo e custo de entrega.</li>
      </ul>

      <h3>2. Segurança e Não Compartilhamento</h3>
      <p>Não vendemos, não alugamos e não compartilhamos dados pessoais com terceiros para fins de marketing. Toda a navegação é protegida por políticas rígidas de segurança (Content Security Policy e criptografia HTTPS/TLS).</p>

      <h3>3. Direitos do Titular de Dados (Art. 18 da LGPD)</h3>
      <p>Você tem o direito de solicitar a qualquer momento a confirmação da existência de tratamento, o acesso aos seus dados, a correção de dados incompletos ou a eliminação de dados tratados. Para exercer seus direitos ou tirar dúvidas sobre privacidade, entre em contato com nosso Encarregado de Dados.</p>

      <div class="legal__box">
        <p><strong>Encarregado pelo Tratamento de Dados Pessoais (DPO):</strong><br>
        Canal de Contato: <a href="mailto:natalie.loja@gmail.com">natalie.loja@gmail.com</a></p>
      </div>
    `,
  }),

  trocas: Object.freeze({
    title: 'Trocas e Devoluções',
    subtitle: 'Diretrizes conforme o Código de Defesa do Consumidor (Lei nº 8.078/1990)',
    content: `
      <p class="legal__lead">Nosso processo de pós-venda respeita integralmente a legislação brasileira, garantindo tranquilidade e segurança em todas as suas compras.</p>

      <h3>1. Direito de Arrependimento (Art. 49 do CDC)</h3>
      <p>Nas compras realizadas fora do estabelecimento comercial físico (como pela internet), o consumidor tem o prazo legal de <strong>7 (sete) dias corridos</strong>, contados a partir da data de recebimento do produto, para desistir da compra sem qualquer custo ou penalidade.</p>
      <p>O produto deve ser devolvido em sua embalagem original, acompanhado de eventuais acessórios e sem indícios de uso inadequado.</p>

      <h3>2. Devolução por Defeito ou Avaria no Transporte</h3>
      <p>Caso o produto apresente qualquer vício de fabricação ou dano decorrente do transporte, o cliente poderá solicitar a substituição por item idêntico (conforme disponibilidade em estoque) ou a restituição integral do valor pago no prazo legal para bens duráveis.</p>

      <h3>3. Como Solicitar</h3>
      <p>Para abrir uma solicitação de troca ou devolução, informe o número de referência do pedido e o motivo através do nosso canal oficial de atendimento:</p>

      <div class="legal__box">
        <p><strong>Canal de Atendimento para Pós-Venda:</strong><br>
        E-mail: <a href="mailto:natalie.loja@gmail.com">natalie.loja@gmail.com</a><br>
        Telefone: <a href="tel:+5517988006008">(17) 98800-6008</a><br>
        Horário: Segunda a sexta-feira, das 9h às 18h</p>
      </div>
    `,
  }),

  termos: Object.freeze({
    title: 'Termos de Uso',
    subtitle: 'Condições gerais de navegação e utilização da vitrine',
    content: `
      <p class="legal__lead">Bem-vindo à vitrine online da Nataliê. Ao navegar em nossa plataforma, você concorda com as condições e termos aqui descritos.</p>

      <h3>1. Objeto e Natureza da Aplicação</h3>
      <p>Esta plataforma opera como vitrine digital e catálogo de produtos natalinos. As ofertas, descrições e condições estão sujeitas à confirmação de disponibilidade de estoque.</p>

      <h3>2. Precisão de Informações e Direitos Autorais</h3>
      <p>Todo o conteúdo textual, logotipos, elementos gráficos e código-fonte são protegidos pela legislação de propriedade intelectual. É proibida a reprodução sem autorização prévia.</p>

      <h3>3. Foro de Eleição</h3>
      <p>Estes termos são regidos pelas leis da República Federativa do Brasil, ficando eleito o foro do domicílio do consumidor para dirimir eventuais controvérsias.</p>

      <div class="legal__box">
        <p><strong>Identificação da Loja:</strong><br>
        Razão Social: Nataliê<br>
        CNPJ: 52.440.583/0001-75<br>
        Localidade: <code>[PENDENTE: Informar Endereço Físico]</code></p>
      </div>
    `,
  }),
});

/**
 * Inicializa o modal de páginas institucionais e políticas legais.
 */
export function initLegalModal() {
  const dialog = /** @type {HTMLDialogElement} */ (qs('#legal-dialog'));
  const titleEl = qs('[data-legal-title]', dialog);
  const subtitleEl = qs('[data-legal-subtitle]', dialog);
  const bodyEl = qs('[data-legal-body]', dialog);

  /** @type {HTMLElement|null} */
  let previousFocus = null;

  function open(sectionKey) {
    const data = LEGAL_CONTENTS[sectionKey] || LEGAL_CONTENTS.sobre;
    previousFocus = /** @type {HTMLElement|null} */ (document.activeElement);

    setText(titleEl, data.title);
    setText(subtitleEl, data.subtitle);
    bodyEl.innerHTML = data.content; // Conteúdo estático seguro e homologado

    if (!dialog.open) {
      dialog.showModal();
      document.documentElement.classList.add('has-modal');
    }
    qs('[data-action="close-legal"]', dialog).focus();
  }

  function close() {
    if (dialog.open) {
      dialog.close();
      document.documentElement.classList.remove('has-modal');
      previousFocus?.focus?.();
    }
  }

  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('has-modal');
    previousFocus?.focus?.();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
    const actionEl = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-action]'));
    if (actionEl?.dataset.action === 'close-legal') close();
  });

  // Escuta cliques em links institucionais e políticas pelo documento
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-action="open-legal"]'));
    if (!target) return;
    e.preventDefault();
    const section = target.dataset.legalSection || 'sobre';
    open(section);
  });

  return Object.freeze({ open, close });
}
