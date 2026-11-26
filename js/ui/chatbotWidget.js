/**
 * chatbotWidget — Componente visual do Chatbot Determinístico da Nataliê.
 *
 * Características:
 * - 100% Client-side e determinístico por cliques de botões.
 * - Auto-scroll suave para novas mensagens.
 * - Acessibilidade completa por teclado (Tab, Enter, Escape).
 * - Sincronia de z-index com o drawer da sacola e modais.
 */
import { qs, setText } from './dom.js';
import { getChatbotNode, getRootNode } from '../data/chatbotTree.js';
import {
  createInitialChatbotState,
  selectChatbotOption,
  navigateToRoot,
  navigateToCategory,
  resetChatbotSession,
  setChatbotOpen,
} from '../domain/chatbotService.js';

/**
 * Inicializa o widget do chatbot no DOM.
 */
export function initChatbotWidget() {
  const container = qs('[data-chatbot-widget]');
  if (!container) return null;

  const fabBtn = qs('[data-chatbot-fab]', container);
  const windowEl = qs('[data-chatbot-window]', container);
  const messagesEl = qs('[data-chatbot-messages]', container);
  const optionsEl = qs('[data-chatbot-options]', container);
  const footerEl = qs('[data-chatbot-footer]', container);
  const backRootBtn = qs('[data-action="chat-back-root"]', container);
  const resetBtn = qs('[data-action="chat-reset"]', container);
  const closeBtn = qs('[data-action="chat-close"]', container);

  let state = createInitialChatbotState();

  // ----- Formatação segura de mensagens -----
  /**
   * Converte texto com quebras de linha em parágrafos seguros sem innerHTML perigoso.
   * @param {string} text
   * @returns {DocumentFragment}
   */
  function formatMessageText(text) {
    const fragment = document.createDocumentFragment();
    const paragraphs = text.split('\n\n');

    paragraphs.forEach((pText) => {
      const p = document.createElement('p');
      const lines = pText.split('\n');
      lines.forEach((line, lineIndex) => {
        if (lineIndex > 0) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      fragment.appendChild(p);
    });

    return fragment;
  }

  // ----- Renderização do Histórico e Opções -----
  function render() {
    // 1. Visibilidade da janela
    const isOpen = state.isOpen;
    windowEl.hidden = !isOpen;
    fabBtn.setAttribute('aria-expanded', String(isOpen));
    container.classList.toggle('is-open', isOpen);

    if (!isOpen) return;

    // 2. Renderização das mensagens do histórico
    messagesEl.replaceChildren(
      ...state.history.map((msg) => {
        const msgWrapper = document.createElement('div');
        msgWrapper.className = `chat-bubble chat-bubble--${msg.sender}`;

        if (msg.sender === 'bot') {
          const avatar = document.createElement('span');
          avatar.className = 'chat-bubble__avatar';
          avatar.setAttribute('aria-hidden', 'true');
          avatar.textContent = '🎄';
          msgWrapper.appendChild(avatar);
        }

        const bubbleContent = document.createElement('div');
        bubbleContent.className = 'chat-bubble__content';
        bubbleContent.appendChild(formatMessageText(msg.text));
        msgWrapper.appendChild(bubbleContent);

        return msgWrapper;
      })
    );

    // Auto-scroll para a última mensagem
    setTimeout(() => {
      messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: 'smooth' });
    }, 40);

    // 3. Renderização das opções interativas do nó atual
    const currentNode = getChatbotNode(state.currentNodeId);
    optionsEl.replaceChildren();

    if (currentNode.type === 'answer') {
      // Nó de resposta final (folha): exibe os dois botões obrigatórios de continuidade
      const continueGroup = document.createElement('div');
      continueGroup.className = 'chat-options__group';

      if (currentNode.categoryId) {
        const catBtn = document.createElement('button');
        catBtn.type = 'button';
        catBtn.className = 'chat-option-btn chat-option-btn--secondary';
        catBtn.innerHTML = `<span>Ver outras dúvidas sobre <strong>${currentNode.categoryTitle || 'esta categoria'}</strong></span> <span class="chat-option-btn__arrow" aria-hidden="true">↺</span>`;
        catBtn.addEventListener('click', () => {
          state = navigateToCategory(state, currentNode.categoryId);
          render();
        });
        continueGroup.appendChild(catBtn);
      }

      const rootBtn = document.createElement('button');
      rootBtn.type = 'button';
      rootBtn.className = 'chat-option-btn chat-option-btn--primary';
      rootBtn.innerHTML = `<span>Voltar ao Menu Principal</span> <span class="chat-option-btn__arrow" aria-hidden="true">🏠</span>`;
      rootBtn.addEventListener('click', () => {
        state = navigateToRoot(state);
        render();
      });
      continueGroup.appendChild(rootBtn);

      optionsEl.appendChild(continueGroup);
    } else if (currentNode.options && currentNode.options.length > 0) {
      // Nó raiz ou nó de categoria: exibe botões com as perguntas/opções
      const optionsList = document.createElement('div');
      optionsList.className = 'chat-options__list';

      currentNode.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-option-btn';
        btn.setAttribute('data-target-id', opt.targetNodeId);

        const labelSpan = document.createElement('span');
        labelSpan.textContent = opt.label;
        btn.appendChild(labelSpan);

        const arrowSpan = document.createElement('span');
        arrowSpan.className = 'chat-option-btn__arrow';
        arrowSpan.setAttribute('aria-hidden', 'true');
        arrowSpan.textContent = '›';
        btn.appendChild(arrowSpan);

        btn.addEventListener('click', () => {
          state = selectChatbotOption(state, opt.targetNodeId, opt.label);
          render();
        });

        optionsList.appendChild(btn);
      });

      optionsEl.appendChild(optionsList);
    }

    // 4. Barra de Ações do Rodapé (botão voltar ao menu principal)
    const isRoot = state.currentNodeId === 'root';
    if (backRootBtn) {
      backRootBtn.hidden = isRoot;
    }
  }

  // ----- Eventos de Controle da Janela -----
  function open() {
    state = setChatbotOpen(state, true);
    render();
    setTimeout(() => {
      const firstBtn = optionsEl.querySelector('button');
      if (firstBtn) /** @type {HTMLElement} */ (firstBtn).focus();
      else closeBtn.focus();
    }, 50);
  }

  function close() {
    state = setChatbotOpen(state, false);
    render();
    fabBtn.focus();
  }

  function toggle() {
    if (state.isOpen) close();
    else open();
  }

  fabBtn.addEventListener('click', toggle);
  closeBtn.addEventListener('click', close);

  resetBtn.addEventListener('click', () => {
    state = resetChatbotSession(state);
    render();
  });

  if (backRootBtn) {
    backRootBtn.addEventListener('click', () => {
      state = navigateToRoot(state);
      render();
    });
  }

  // Tecla Escape fecha a janela
  windowEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.isOpen) {
      e.stopPropagation();
      close();
    }
  });

  // Renderização inicial (fechado)
  render();

  return Object.freeze({
    open,
    close,
    toggle,
    isOpen: () => state.isOpen,
  });
}
