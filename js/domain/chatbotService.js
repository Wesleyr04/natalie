/**
 * chatbotService — Máquina de estados determinística para a navegação do Chatbot.
 *
 * Funções puras e imutáveis:
 * - Controle de histórico (mensagens trocadas).
 * - Transições de nós (raiz ↔ categoria ↔ resposta).
 * - Ações de continuidade e retorno.
 */
import { getChatbotNode, getRootNode, CHATBOT_WELCOME_MESSAGE } from '../data/chatbotTree.js';

/**
 * @typedef {Object} ChatMessage
 * @property {string} id
 * @property {'bot'|'user'} sender
 * @property {string} text
 * @property {number} timestamp
 */

/**
 * @typedef {Object} ChatbotState
 * @property {boolean} isOpen
 * @property {string} currentNodeId
 * @property {ReadonlyArray<ChatMessage>} history
 */

let messageCounter = 0;

/**
 * Cria uma mensagem do histórico.
 * @param {'bot'|'user'} sender
 * @param {string} text
 * @returns {ChatMessage}
 */
export function createChatMessage(sender, text) {
  messageCounter += 1;
  return Object.freeze({
    id: `msg-${Date.now()}-${messageCounter}`,
    sender,
    text,
    timestamp: Date.now(),
  });
}

/**
 * Cria o estado inicial do chatbot.
 * @returns {ChatbotState}
 */
export function createInitialChatbotState() {
  const rootNode = getRootNode();
  return Object.freeze({
    isOpen: false,
    currentNodeId: rootNode.id,
    history: Object.freeze([createChatMessage('bot', CHATBOT_WELCOME_MESSAGE)]),
  });
}

/**
 * Processa o clique em uma opção do nó atual.
 * @param {ChatbotState} state
 * @param {string} targetNodeId
 * @param {string} optionLabel
 * @returns {ChatbotState}
 */
export function selectChatbotOption(state, targetNodeId, optionLabel) {
  const targetNode = getChatbotNode(targetNodeId);
  const userMsg = createChatMessage('user', optionLabel);
  const botMsg = createChatMessage('bot', targetNode.message);

  return Object.freeze({
    ...state,
    currentNodeId: targetNode.id,
    history: Object.freeze([...state.history, userMsg, botMsg]),
  });
}

/**
 * Retorna ao menu principal.
 * @param {ChatbotState} state
 * @returns {ChatbotState}
 */
export function navigateToRoot(state) {
  const rootNode = getRootNode();
  const botMsg = createChatMessage('bot', 'Como podemos ajudar você agora? Selecione uma das categorias do menu:');

  return Object.freeze({
    ...state,
    currentNodeId: rootNode.id,
    history: Object.freeze([...state.history, botMsg]),
  });
}

/**
 * Retorna ao submenu de uma categoria específica.
 * @param {ChatbotState} state
 * @param {string} categoryId
 * @returns {ChatbotState}
 */
export function navigateToCategory(state, categoryId) {
  const catNode = getChatbotNode(categoryId);
  const botMsg = createChatMessage('bot', `Selecione outra dúvida sobre ${catNode.categoryTitle || 'esta categoria'}:`);

  return Object.freeze({
    ...state,
    currentNodeId: catNode.id,
    history: Object.freeze([...state.history, botMsg]),
  });
}

/**
 * Reinicia e limpa o atendimento, voltando ao estado inicial.
 * @param {ChatbotState} state
 * @returns {ChatbotState}
 */
export function resetChatbotSession(state) {
  const rootNode = getRootNode();
  return Object.freeze({
    ...state,
    currentNodeId: rootNode.id,
    history: Object.freeze([createChatMessage('bot', CHATBOT_WELCOME_MESSAGE)]),
  });
}

/**
 * Alterna abertura ou fechamento da janela do chatbot.
 * @param {ChatbotState} state
 * @param {boolean} [forced]
 * @returns {ChatbotState}
 */
export function setChatbotOpen(state, forced) {
  const nextOpen = typeof forced === 'boolean' ? forced : !state.isOpen;
  return Object.freeze({
    ...state,
    isOpen: nextOpen,
  });
}
