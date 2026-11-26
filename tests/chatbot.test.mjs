import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHATBOT_TREE, CHATBOT_WELCOME_MESSAGE, getChatbotNode, getRootNode } from '../js/data/chatbotTree.js';
import {
  createInitialChatbotState,
  selectChatbotOption,
  navigateToRoot,
  navigateToCategory,
  resetChatbotSession,
  setChatbotOpen,
} from '../js/domain/chatbotService.js';
import { normalizeText } from '../js/domain/validation.js';

test('chatbot: nó raiz contém a mensagem oficial e as 6 categorias obrigatórias', () => {
  const root = getRootNode();
  assert.equal(root.id, 'root');
  assert.equal(root.type, 'root');
  assert.equal(root.message, CHATBOT_WELCOME_MESSAGE);
  assert.ok(root.options && root.options.length === 6, 'Menu principal deve conter exatamente 6 categorias');

  const expectedCategories = [
    'cat-produtos',
    'cat-frete',
    'cat-pedidos',
    'cat-pagamentos',
    'cat-trocas',
    'cat-sobre',
  ];

  const targetIds = root.options.map((opt) => opt.targetNodeId);
  assert.deepEqual(targetIds, expectedCategories);
});

test('chatbot: cada um dos 6 submenus possui exatamente 4 perguntas vinculadas a respostas válidas', () => {
  const categoryIds = [
    'cat-produtos',
    'cat-frete',
    'cat-pedidos',
    'cat-pagamentos',
    'cat-trocas',
    'cat-sobre',
  ];

  let totalQuestions = 0;

  for (const catId of categoryIds) {
    const node = getChatbotNode(catId);
    assert.equal(node.type, 'category', `Nó ${catId} deve ser do tipo category`);
    assert.ok(node.options && node.options.length === 4, `Categoria ${catId} deve ter exatamente 4 perguntas`);

    totalQuestions += node.options.length;

    for (const opt of node.options) {
      assert.ok(opt.label.trim().length > 0);
      const answerNode = getChatbotNode(opt.targetNodeId);
      assert.equal(answerNode.type, 'answer', `Nó alvo ${opt.targetNodeId} deve ser do tipo answer`);
      assert.equal(answerNode.categoryId, catId, `Nó de resposta deve apontar para a categoria pai ${catId}`);
      assert.ok(answerNode.message.trim().length > 20, `Resposta ${opt.targetNodeId} deve ter conteúdo descritivo`);
    }
  }

  assert.equal(totalQuestions, 24, 'O chatbot deve possuir exatamente 24 perguntas cadastradas');
});

test('chatbot: conformidade estrita das respostas com as regras da Nataliê', () => {
  const prohibitedTerms = ['pisca', 'led', 'iluminação', 'iluminacao', 'fio de fada'];

  for (const [nodeId, node] of Object.entries(CHATBOT_TREE)) {
    if (node.type === 'answer') {
      const normalized = normalizeText(node.message);

      // 1. Zero menção a iluminação / LED / pisca-pisca
      for (const term of prohibitedTerms) {
        assert.equal(
          normalized.includes(term),
          false,
          `Resposta ${nodeId} não pode conter o termo proibido "${term}"`
        );
      }

      // 2. Regra de Frete: Sem spoiler antecipado de frete grátis na resposta fixa
      if (nodeId === 'ans-frete-3') {
        assert.equal(
          normalized.includes('gratis') || normalized.includes('gratuito'),
          false,
          'A resposta ans-frete-3 não deve anunciar antecipadamente que o frete é grátis sem cálculo de CEP'
        );
      }

      // 3. Resposta de identidade da loja contém o texto oficial
      if (nodeId === 'ans-sobre-1') {
        assert.ok(
          node.message.includes('A Nataliê nasceu para tornar o Natal ainda mais especial'),
          'Resposta ans-sobre-1 deve conter o texto oficial da marca'
        );
      }

      // 4. Resposta sobre devoluções cita o CDC e prazo de 7 dias
      if (nodeId === 'ans-troca-3' || nodeId === 'ans-troca-2') {
        assert.ok(
          node.message.includes('Art') && (node.message.includes('49') || node.message.includes('7')),
          `Resposta ${nodeId} deve referenciar o Art. 49 do CDC ou os 7 dias corridos`
        );
      }

      // 5. Resposta sobre segurança cita a LGPD
      if (nodeId === 'ans-pag-4') {
        assert.ok(
          node.message.includes('LGPD') || node.message.includes('13.709'),
          'Resposta ans-pag-4 deve citar a LGPD'
        );
      }
    }
  }
});

test('chatbot: máquina de estados e fluxo de navegação determinística', () => {
  let state = createInitialChatbotState();

  // Estado inicial
  assert.equal(state.isOpen, false);
  assert.equal(state.currentNodeId, 'root');
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].sender, 'bot');

  // Abrir widget
  state = setChatbotOpen(state, true);
  assert.equal(state.isOpen, true);

  // Navegar para categoria Produtos
  state = selectChatbotOption(state, 'cat-produtos', '1. Produtos');
  assert.equal(state.currentNodeId, 'cat-produtos');
  assert.equal(state.history.length, 3);
  assert.equal(state.history[1].sender, 'user');
  assert.equal(state.history[1].text, '1. Produtos');
  assert.equal(state.history[2].sender, 'bot');

  // Selecionar pergunta dentro de Produtos
  state = selectChatbotOption(state, 'ans-prod-1', 'Quais produtos estão disponíveis?');
  assert.equal(state.currentNodeId, 'ans-prod-1');
  assert.equal(state.history.length, 5);
  assert.equal(state.history[3].sender, 'user');
  assert.equal(state.history[4].sender, 'bot');

  // Ação de retorno: Ver outras dúvidas sobre Produtos
  state = navigateToCategory(state, 'cat-produtos');
  assert.equal(state.currentNodeId, 'cat-produtos');
  assert.equal(state.history.length, 6);

  // Ação de retorno: Voltar ao Menu Principal
  state = navigateToRoot(state);
  assert.equal(state.currentNodeId, 'root');
  assert.equal(state.history.length, 7);

  // Reiniciar atendimento
  state = resetChatbotSession(state);
  assert.equal(state.currentNodeId, 'root');
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].sender, 'bot');
});
