/**
 * Árvore de Decisão Determinística do Chatbot de Atendimento Nataliê.
 *
 * Estrutura 100% estática, imutável e client-side:
 * - Zero IA / Zero NLP / Zero input livre.
 * - 6 Categorias no Menu Principal.
 * - 4 Perguntas por categoria (24 perguntas no total).
 * - Sem menções a iluminação/LED/pisca-pisca.
 * - Sem spoilers prévios de frete grátis.
 */

export const CHATBOT_WELCOME_MESSAGE =
  'Olá! Seja bem-vindo(a) à Nataliê! 🎄\nComo podemos ajudar você hoje? Selecione uma das opções abaixo:';

/**
 * @typedef {Object} ChatOption
 * @property {string} id
 * @property {string} label
 * @property {string} targetNodeId
 */

/**
 * @typedef {Object} ChatNode
 * @property {string} id
 * @property {'root'|'category'|'answer'} type
 * @property {string} [categoryId]
 * @property {string} [categoryTitle]
 * @property {string} title
 * @property {string} message
 * @property {ReadonlyArray<ChatOption>} [options]
 */

/** @type {Record<string, ChatNode>} */
const NODES = {
  // ==========================================
  // NÓ RAIZ (MENU PRINCIPAL)
  // ==========================================
  root: {
    id: 'root',
    type: 'root',
    title: 'Menu Principal',
    message: CHATBOT_WELCOME_MESSAGE,
    options: [
      { id: 'opt-cat-produtos', label: '1. Produtos', targetNodeId: 'cat-produtos' },
      { id: 'opt-cat-frete', label: '2. Frete e entrega', targetNodeId: 'cat-frete' },
      { id: 'opt-cat-pedidos', label: '3. Pedidos', targetNodeId: 'cat-pedidos' },
      { id: 'opt-cat-pagamentos', label: '4. Pagamentos', targetNodeId: 'cat-pagamentos' },
      { id: 'opt-cat-trocas', label: '5. Trocas e devoluções', targetNodeId: 'cat-trocas' },
      { id: 'opt-cat-sobre', label: '6. Sobre a Nataliê', targetNodeId: 'cat-sobre' },
    ],
  },

  // ==========================================
  // 1. PRODUTOS (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-produtos': {
    id: 'cat-produtos',
    type: 'category',
    categoryId: 'cat-produtos',
    categoryTitle: 'Produtos',
    title: 'Dúvidas sobre Produtos',
    message: 'Selecione abaixo a dúvida que deseja esclarecer sobre nossos produtos:',
    options: [
      { id: 'opt-prod-1', label: 'Quais produtos estão disponíveis?', targetNodeId: 'ans-prod-1' },
      { id: 'opt-prod-2', label: 'Como consultar informações de um produto?', targetNodeId: 'ans-prod-2' },
      { id: 'opt-prod-3', label: 'Os produtos estão disponíveis em estoque?', targetNodeId: 'ans-prod-3' },
      { id: 'opt-prod-4', label: 'Como realizar uma compra?', targetNodeId: 'ans-prod-4' },
    ],
  },
  'ans-prod-1': {
    id: 'ans-prod-1',
    type: 'answer',
    categoryId: 'cat-produtos',
    categoryTitle: 'Produtos',
    title: 'Quais produtos estão disponíveis?',
    message:
      'A curadoria da Nataliê reúne artigos natalinos selecionados em nossas categorias:\n\n' +
      '• Árvores de Natal: modelos tradicionais com folhagem volumosa e bases reforçadas;\n' +
      '• Guirlandas: modelos tradicionais de pinheiro e opções decoradas de luxo;\n' +
      '• Cordões de Luz: artigos luminosos para ornamentação de árvores e ambientes;\n' +
      '• Enfeites e Decoração: figuras temáticas clássicas como Papai Noel e gnomos artesanais.\n\n' +
      'Você pode navegar por todas as categorias na barra de filtros da vitrine.',
  },
  'ans-prod-2': {
    id: 'ans-prod-2',
    type: 'answer',
    categoryId: 'cat-produtos',
    categoryTitle: 'Produtos',
    title: 'Como consultar informações de um produto?',
    message:
      'Basta clicar sobre o card de qualquer produto na vitrine para abrir a visualização detalhada (Página de Detalhes).\n\n' +
      'Nela você encontra galeria de fotos ampliadas com múltiplos ângulos, visão geral detalhada, dimensões exatas, materiais de confecção, cores e conteúdo da embalagem.',
  },
  'ans-prod-3': {
    id: 'ans-prod-3',
    type: 'answer',
    categoryId: 'cat-produtos',
    categoryTitle: 'Produtos',
    title: 'Os produtos estão disponíveis em estoque?',
    message:
      'Os produtos com valor comercial confirmado e disponibilidade imediata apresentam o botão "Adicionar à Sacola" ativo na vitrine.\n\n' +
      'Itens em catálogo com preço sob homologação são identificados com a indicação "Sob consulta", não permitindo compra com valores não confirmados. Peças sem estoque no momento indicam "Esgotado".',
  },
  'ans-prod-4': {
    id: 'ans-prod-4',
    type: 'answer',
    categoryId: 'cat-produtos',
    categoryTitle: 'Produtos',
    title: 'Como realizar uma compra?',
    message:
      'Comprar na Nataliê é simples e rápido:\n\n' +
      '1. Escolha seus itens na vitrine ou abra os detalhes para ver fotos e especificações;\n' +
      '2. Defina a quantidade desejada e clique em "Adicionar à Sacola";\n' +
      '3. Abra a sacola pelo ícone no topo da página, consulte o seu CEP de entrega e clique em "Finalizar pedido".',
  },

  // ==========================================
  // 2. FRETE E ENTREGA (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-frete': {
    id: 'cat-frete',
    type: 'category',
    categoryId: 'cat-frete',
    categoryTitle: 'Frete e entrega',
    title: 'Dúvidas sobre Frete e Entrega',
    message: 'Selecione a dúvida que deseja consultar sobre entregas e prazos:',
    options: [
      { id: 'opt-frete-1', label: 'Como funciona a entrega?', targetNodeId: 'ans-frete-1' },
      { id: 'opt-frete-2', label: 'Qual o prazo de entrega?', targetNodeId: 'ans-frete-2' },
      { id: 'opt-frete-3', label: 'Como consultar o valor do frete?', targetNodeId: 'ans-frete-3' },
      { id: 'opt-frete-4', label: 'Quais regiões são atendidas?', targetNodeId: 'ans-frete-4' },
    ],
  },
  'ans-frete-1': {
    id: 'ans-frete-1',
    type: 'answer',
    categoryId: 'cat-frete',
    categoryTitle: 'Frete e entrega',
    title: 'Como funciona a entrega?',
    message:
      'Todas as peças da Nataliê são preparadas com proteção especial para garantir que cheguem intactas ao seu lar.\n\n' +
      'Após a aprovação do pedido, a encomenda é despachada diretamente para o endereço residencial indicado, com acompanhamento de envio.',
  },
  'ans-frete-2': {
    id: 'ans-frete-2',
    type: 'answer',
    categoryId: 'cat-frete',
    categoryTitle: 'Frete e entrega',
    title: 'Qual o prazo de entrega?',
    message:
      'O prazo de entrega é estimado de acordo com a sua região postal de destino.\n\n' +
      'Para saber a estimativa exata em dias úteis para o seu endereço, basta informar o seu CEP no calculador disponível dentro da Sacola de Compras.',
  },
  'ans-frete-3': {
    id: 'ans-frete-3',
    type: 'answer',
    categoryId: 'cat-frete',
    categoryTitle: 'Frete e entrega',
    title: 'Como consultar o valor do frete?',
    message:
      'Para consultar o valor exato e as condições de envio para o seu endereço:\n\n' +
      '1. Abra a Sacola de Compras clicando no ícone de sacola no topo da página;\n' +
      '2. Localize a seção "Calcular frete e prazo";\n' +
      '3. Digite os 8 dígitos do seu CEP (formato 00000-000) e clique no botão "Calcular".',
  },
  'ans-frete-4': {
    id: 'ans-frete-4',
    type: 'answer',
    categoryId: 'cat-frete',
    categoryTitle: 'Frete e entrega',
    title: 'Quais regiões são atendidas?',
    message:
      'A Nataliê atende todo o território nacional coberto pela malha de distribuição logística e transportadoras parceiras.\n\n' +
      'Basta informar o seu CEP na sacola de compras para validar o atendimento e conferir os prazos previstos para a sua localidade.',
  },

  // ==========================================
  // 3. PEDIDOS (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-pedidos': {
    id: 'cat-pedidos',
    type: 'category',
    categoryId: 'cat-pedidos',
    categoryTitle: 'Pedidos',
    title: 'Dúvidas sobre Pedidos',
    message: 'Escolha uma opção sobre o andamento e gerenciamento de pedidos:',
    options: [
      { id: 'opt-ped-1', label: 'Como acompanhar meu pedido?', targetNodeId: 'ans-ped-1' },
      { id: 'opt-ped-2', label: 'Como sei se meu pedido foi confirmado?', targetNodeId: 'ans-ped-2' },
      { id: 'opt-ped-3', label: 'Posso cancelar um pedido?', targetNodeId: 'ans-ped-3' },
      { id: 'opt-ped-4', label: 'Não recebi meu pedido. O que fazer?', targetNodeId: 'ans-ped-4' },
    ],
  },
  'ans-ped-1': {
    id: 'ans-ped-1',
    type: 'answer',
    categoryId: 'cat-pedidos',
    categoryTitle: 'Pedidos',
    title: 'Como acompanhar meu pedido?',
    message:
      'Todas as atualizações sobre o processamento, faturamento e código de rastreamento são enviadas para os dados de contato cadastrados no momento da compra.\n\n' +
      'Você receberá notificações a cada avanço na separação e no envio da sua encomenda.',
  },
  'ans-ped-2': {
    id: 'ans-ped-2',
    type: 'answer',
    categoryId: 'cat-pedidos',
    categoryTitle: 'Pedidos',
    title: 'Como sei se meu pedido foi confirmado?',
    message:
      'Assim que a instituição financeira confirma a transação, você recebe a confirmação imediata em tela com o resumo dos itens, valor total e código de referência do pedido, além do comprovante enviado ao seu e-mail.',
  },
  'ans-ped-3': {
    id: 'ans-ped-3',
    type: 'answer',
    categoryId: 'cat-pedidos',
    categoryTitle: 'Pedidos',
    title: 'Posso cancelar um pedido?',
    message:
      'Sim. Caso o pedido ainda não tenha sido despachado, o cancelamento pode ser solicitado diretamente pelo canal oficial de suporte.\n\n' +
      'Se o pedido já tiver sido entregue, você poderá solicitar a devolução dentro do prazo legal de 7 dias corridos pelo Direito de Arrependimento (Art. 49 do CDC).',
  },
  'ans-ped-4': {
    id: 'ans-ped-4',
    type: 'answer',
    categoryId: 'cat-pedidos',
    categoryTitle: 'Pedidos',
    title: 'Não recebi meu pedido. O que fazer?',
    message:
      'Primeiro, verifique se a data atual está dentro do prazo estimado informado para o seu CEP na finalização da compra.\n\n' +
      'Caso haja qualquer divergência ou prazo expirado, entre em contato imediatamente pelo canal de suporte (disponível no rodapé ou na seção Contato) informando o código de referência do seu pedido para averiguação prioritária.',
  },

  // ==========================================
  // 4. PAGAMENTOS (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-pagamentos': {
    id: 'cat-pagamentos',
    type: 'category',
    categoryId: 'cat-pagamentos',
    categoryTitle: 'Pagamentos',
    title: 'Dúvidas sobre Pagamentos',
    message: 'Selecione a dúvida que deseja consultar sobre pagamentos:',
    options: [
      { id: 'opt-pag-1', label: 'Quais formas de pagamento são aceitas?', targetNodeId: 'ans-pag-1' },
      { id: 'opt-pag-2', label: 'Meu pagamento não foi aprovado.', targetNodeId: 'ans-pag-2' },
      { id: 'opt-pag-3', label: 'Como funciona a confirmação do pagamento?', targetNodeId: 'ans-pag-3' },
      { id: 'opt-pag-4', label: 'É seguro comprar na Nataliê?', targetNodeId: 'ans-pag-4' },
    ],
  },
  'ans-pag-1': {
    id: 'ans-pag-1',
    type: 'answer',
    categoryId: 'cat-pagamentos',
    categoryTitle: 'Pagamentos',
    title: 'Quais formas de pagamento são aceitas?',
    message:
      'A Nataliê disponibiliza modalidades práticas e seguras para a sua compra:\n\n' +
      '• Pix à vista: compensação imediata;\n' +
      '• Cartão de crédito: parcelamento sem juros conforme indicado nas condições comerciais de cada produto;\n' +
      '• Boleto bancário: compensação conforme os prazos bancários convencionais.',
  },
  'ans-pag-2': {
    id: 'ans-pag-2',
    type: 'answer',
    categoryId: 'cat-pagamentos',
    categoryTitle: 'Pagamentos',
    title: 'Meu pagamento não foi aprovado.',
    message:
      'Pagamentos não aprovados geralmente ocorrem por divergência de dados cadastrais, limite insuficiente no cartão ou bloqueios preventivos da instituição financeira.\n\n' +
      'Recomendamos verificar os dados informados, contatar o banco emissor ou optar pelo pagamento instantâneo via Pix.',
  },
  'ans-pag-3': {
    id: 'ans-pag-3',
    type: 'answer',
    categoryId: 'cat-pagamentos',
    categoryTitle: 'Pagamentos',
    title: 'Como funciona a confirmação do pagamento?',
    message:
      'O processamento é automático:\n\n' +
      '• Pix: confirmação imediata em poucos segundos;\n' +
      '• Cartão de crédito: aprovação em poucos minutos pela operadora;\n' +
      '• Boleto: compensação bancária em até 2 dias úteis.',
  },
  'ans-pag-4': {
    id: 'ans-pag-4',
    type: 'answer',
    categoryId: 'cat-pagamentos',
    categoryTitle: 'Pagamentos',
    title: 'É seguro comprar na Nataliê?',
    message:
      'Sim, a segurança e a transparência são pilares inegociáveis da Nataliê:\n\n' +
      '• Transparência comercial com preços claros em moeda nacional (BRL);\n' +
      '• Proteção e criptografia HTTPS em todas as comunicações;\n' +
      '• Tratamento ético de dados conforme a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018), sem compartilhamento indevido.',
  },

  // ==========================================
  // 5. TROCAS E DEVOLUÇÕES (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-trocas': {
    id: 'cat-trocas',
    type: 'category',
    categoryId: 'cat-trocas',
    categoryTitle: 'Trocas e devoluções',
    title: 'Dúvidas sobre Trocas e Devoluções',
    message: 'Selecione a dúvida desejada sobre trocas, devoluções e garantias:',
    options: [
      { id: 'opt-troca-1', label: 'Como solicitar uma troca?', targetNodeId: 'ans-troca-1' },
      { id: 'opt-troca-2', label: 'Como solicitar uma devolução?', targetNodeId: 'ans-troca-2' },
      { id: 'opt-troca-3', label: 'Qual é o prazo para solicitar uma devolução?', targetNodeId: 'ans-troca-3' },
      { id: 'opt-troca-4', label: 'Meu produto chegou com defeito. O que fazer?', targetNodeId: 'ans-troca-4' },
    ],
  },
  'ans-troca-1': {
    id: 'ans-troca-1',
    type: 'answer',
    categoryId: 'cat-trocas',
    categoryTitle: 'Trocas e devoluções',
    title: 'Como solicitar uma troca?',
    message:
      'Para solicitar uma troca, entre em contato com nosso atendimento oficial (indicado no rodapé da loja) informando o número do pedido e o item desejado.\n\n' +
      'O produto deve estar sem sinais de uso, em sua embalagem original e acompanhado de eventuais acessórios.',
  },
  'ans-troca-2': {
    id: 'ans-troca-2',
    type: 'answer',
    categoryId: 'cat-trocas',
    categoryTitle: 'Trocas e devoluções',
    title: 'Como solicitar uma devolução?',
    message:
      'Conforme o Código de Defesa do Consumidor (Art. 49 do CDC), você pode desistir da compra realizada online pelo Direito de Arrependimento.\n\n' +
      'Para solicitar a devolução e o reembolso integral, basta enviar uma mensagem ao canal de suporte da loja com o número do seu pedido.',
  },
  'ans-troca-3': {
    id: 'ans-troca-3',
    type: 'answer',
    categoryId: 'cat-trocas',
    categoryTitle: 'Trocas e devoluções',
    title: 'Qual é o prazo para solicitar uma devolução?',
    message:
      'O prazo legal para arrependimento e devolução é de até 7 (sete) dias corridos, contados a partir da data de entrega do produto no seu endereço, conforme prevê o Artigo 49 do Código de Defesa do Consumidor.',
  },
  'ans-troca-4': {
    id: 'ans-troca-4',
    type: 'answer',
    categoryId: 'cat-trocas',
    categoryTitle: 'Trocas e devoluções',
    title: 'Meu produto chegou com defeito. O que fazer?',
    message:
      'Caso identifique qualquer defeito ou dano decorrente do transporte:\n\n' +
      '1. Não utilize o item e guarde a embalagem original;\n' +
      '2. Registre fotos da avaria e da embalagem;\n' +
      '3. Envie para o nosso canal de suporte para providenciarmos a troca imediata sem custo ou a restituição integral do valor.',
  },

  // ==========================================
  // 6. SOBRE A NATALIÊ (SUBMENU & RESPOSTAS)
  // ==========================================
  'cat-sobre': {
    id: 'cat-sobre',
    type: 'category',
    categoryId: 'cat-sobre',
    categoryTitle: 'Sobre a Nataliê',
    title: 'Conheça a Nataliê',
    message: 'Selecione o assunto que deseja conhecer sobre a nossa história e princípios:',
    options: [
      { id: 'opt-sobre-1', label: 'Quem é a Nataliê?', targetNodeId: 'ans-sobre-1' },
      { id: 'opt-sobre-2', label: 'Quais são os compromissos da loja?', targetNodeId: 'ans-sobre-2' },
      { id: 'opt-sobre-3', label: 'Como consultar as políticas da loja?', targetNodeId: 'ans-sobre-3' },
      { id: 'opt-sobre-4', label: 'Como entrar em contato com o atendimento?', targetNodeId: 'ans-sobre-4' },
    ],
  },
  'ans-sobre-1': {
    id: 'ans-sobre-1',
    type: 'answer',
    categoryId: 'cat-sobre',
    categoryTitle: 'Sobre a Nataliê',
    title: 'Quem é a Nataliê?',
    message:
      '"A Nataliê nasceu para tornar o Natal ainda mais especial. Reunimos produtos e elementos decorativos para transformar ambientes, celebrar encontros e criar momentos memoráveis. Nosso propósito é levar o encanto do Natal a cada detalhe."',
  },
  'ans-sobre-2': {
    id: 'ans-sobre-2',
    type: 'answer',
    categoryId: 'cat-sobre',
    categoryTitle: 'Sobre a Nataliê',
    title: 'Quais são os compromissos da loja?',
    message:
      'A Nataliê é pautada em 5 compromissos fundamentais:\n\n' +
      '1. Organização e clareza nas informações dos produtos;\n' +
      '2. Transparência nas condições comerciais;\n' +
      '3. Facilidade de navegação e compra acessível;\n' +
      '4. Atenção e cuidado na experiência de entrega;\n' +
      '5. Compromisso com uma experiência de compra segura e confiável.',
  },
  'ans-sobre-3': {
    id: 'ans-sobre-3',
    type: 'answer',
    categoryId: 'cat-sobre',
    categoryTitle: 'Sobre a Nataliê',
    title: 'Como consultar as políticas da loja?',
    message:
      'Todas as diretrizes e termos legais da Nataliê estão disponíveis integralmente no rodapé de todas as páginas da loja:\n\n' +
      '• Política de Privacidade (LGPD — Lei nº 13.709/2018);\n' +
      '• Trocas e Devoluções (CDC — Lei nº 8.078/1990);\n' +
      '• Termos de Uso da Loja Virtual.',
  },
  'ans-sobre-4': {
    id: 'ans-sobre-4',
    type: 'answer',
    categoryId: 'cat-sobre',
    categoryTitle: 'Sobre a Nataliê',
    title: 'Como entrar em contato com o atendimento?',
    message:
      'Você pode acionar o nosso atendimento através dos canais oficiais indicados na seção "Contato & Atendimento" no rodapé da página ou clicando no botão "Contato" no menu superior.\n\n' +
      'Nosso horário de suporte é de segunda a sexta-feira, das 9h às 18h.',
  },
};

/** Árvore completa congelada para integridade e imutabilidade */
export const CHATBOT_TREE = Object.freeze(
  Object.fromEntries(
    Object.entries(NODES).map(([key, node]) => [
      key,
      Object.freeze({
        ...node,
        options: node.options ? Object.freeze(node.options.map((opt) => Object.freeze({ ...opt }))) : undefined,
      }),
    ])
  )
);

/**
 * Obtém o nó da árvore pelo ID. Retorna o nó raiz se o ID for inválido.
 * @param {string} [id]
 * @returns {ChatNode}
 */
export function getChatbotNode(id) {
  if (!id || !CHATBOT_TREE[id]) return CHATBOT_TREE.root;
  return CHATBOT_TREE[id];
}

/**
 * Retorna o nó raiz do Chatbot (Menu Principal).
 * @returns {ChatNode}
 */
export function getRootNode() {
  return CHATBOT_TREE.root;
}
