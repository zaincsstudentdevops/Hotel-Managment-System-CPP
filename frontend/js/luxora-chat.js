(function () {
  'use strict';

  const state = {
    conversations: [],
    activeId: null,
    request: null,
    nextMessageId: 1
  };

  function activeConversation() {
    return state.conversations.find(conversation => conversation.id === state.activeId);
  }

  function createConversation() {
    const conversation = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: 'New conversation',
      messages: []
    };
    state.conversations.unshift(conversation);
    state.activeId = conversation.id;
    renderConversationList();
    renderConversation();
    return conversation;
  }

  function ensureConversation() {
    return activeConversation() || createConversation();
  }

  function renderConversationList() {
    const list = document.getElementById('luxoraConversationList');
    list.replaceChildren();
    if (!state.conversations.length) {
      const empty = document.createElement('p');
      empty.className = 'luxora-history-empty';
      empty.textContent = 'Your conversations in this session will appear here.';
      list.appendChild(empty);
      return;
    }

    state.conversations.forEach(conversation => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `luxora-conversation-item${conversation.id === state.activeId ? ' active' : ''}`;
      button.setAttribute('aria-current', conversation.id === state.activeId ? 'true' : 'false');
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-5.5A7.5 7.5 0 1 1 20 11.5Z"/></svg>';
      const title = document.createElement('span');
      title.textContent = conversation.title;
      button.appendChild(title);
      button.addEventListener('click', () => {
        state.activeId = conversation.id;
        document.getElementById('luxoraWorkspace').classList.remove('history-open');
        renderConversationList();
        renderConversation();
      });
      list.appendChild(button);
    });
  }

  function renderConversation() {
    const conversation = activeConversation();
    const welcome = document.getElementById('luxoraWelcome');
    const messages = document.getElementById('luxoraChatMessages');
    const hasMessages = Boolean(conversation && conversation.messages.length);
    welcome.hidden = hasMessages;
    messages.hidden = !hasMessages;
    messages.replaceChildren();
    if (conversation) {
      conversation.messages.forEach(message => messages.appendChild(createMessageElement(message)));
    }
    messages.scrollTop = messages.scrollHeight;
  }

  function createMessageElement(message) {
    const article = document.createElement('article');
    article.className = `luxora-message luxora-message-${message.role}`;
    article.dataset.messageId = String(message.id);
    updateMessageElement(article, message);
    return article;
  }

  function updateMessageElement(article, message) {
    article.replaceChildren();
    if (message.role === 'user') {
      article.textContent = message.content;
      return;
    }

    const heading = document.createElement('div');
    heading.className = 'luxora-message-heading';
    const mark = document.createElement('span');
    mark.className = 'luxora-message-mark';
    mark.textContent = '✦';
    const label = document.createElement('span');
    label.className = 'luxora-message-name';
    label.textContent = 'Luxora AI';
    heading.append(mark, label);

    const body = document.createElement('div');
    body.className = 'luxora-message-body';
    renderMarkdown(body, message.content || '');
    article.append(heading, body);

    if (message.errorMessage) {
      const error = document.createElement('div');
      error.className = 'luxora-message-error';
      error.textContent = message.errorMessage;
      article.appendChild(error);
    } else if (message.status === 'streaming' && !message.content) {
      const thinking = document.createElement('div');
      thinking.className = 'luxora-thinking';
      thinking.innerHTML = '<span></span><span></span><span></span>';
      thinking.setAttribute('aria-label', 'Luxora is thinking');
      article.appendChild(thinking);
    }

    if (Array.isArray(message.sources) && message.sources.length) {
      const sources = document.createElement('div');
      sources.className = 'luxora-message-sources';
      const projectSources = message.sources.filter(source =>
        source && source.kind === 'project'
      );
      const webSources = message.sources.filter(source =>
        source && source.kind !== 'project'
      );
      if (projectSources.length) {
        const title = document.createElement('strong');
        title.textContent = 'Project source excerpts';
        sources.appendChild(title);
        projectSources.forEach(source => {
          if (typeof source.path !== 'string' ||
              typeof source.excerpt !== 'string') return;
          const details = document.createElement('details');
          details.className = 'luxora-message-source-code';
          const summary = document.createElement('summary');
          summary.textContent = `${source.path}:${source.first_line}-${source.last_line}`;
          const code = document.createElement('pre');
          code.textContent = source.excerpt;
          details.append(summary, code);
          sources.appendChild(details);
        });
      }
      if (webSources.length) {
        const title = document.createElement('strong');
        title.textContent = 'Web sources';
        sources.appendChild(title);
      }
      webSources.forEach(source => {
        let url;
        try {
          url = new URL(source.url);
        } catch (error) {
          return;
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
        const link = document.createElement('a');
        link.className = 'luxora-message-source';
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = source.title || url.hostname;
        const host = document.createElement('span');
        host.textContent = url.hostname;
        link.appendChild(host);
        sources.appendChild(link);
      });
      article.appendChild(sources);
    }

    if (message.meta && (message.meta.hotelDataUsed ||
        message.meta.internetSearchUsed || message.meta.sourceCodeUsed)) {
      const meta = document.createElement('div');
      meta.className = 'luxora-message-meta';
      const details = [];
      if (message.meta.hotelDataUsed) details.push('Hotel data');
      if (message.meta.ucsUsed) details.push('UCS recommendation');
      if (message.meta.internetSearchUsed) details.push('Web research');
      if (message.meta.sourceCodeUsed) details.push('Project source');
      meta.textContent = `Used: ${details.join(' · ')}`;
      article.appendChild(meta);
    }

    const actions = document.createElement('div');
    actions.className = 'luxora-message-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'luxora-response-action';
    copy.textContent = 'Copy';
    copy.addEventListener('click', () => copyMessage(message.content || '', copy));
    actions.appendChild(copy);
    if (['complete', 'error', 'stopped'].includes(message.status) &&
        isLatestAssistant(message.id)) {
      const regenerate = document.createElement('button');
      regenerate.type = 'button';
      regenerate.className = 'luxora-response-action';
      regenerate.textContent = message.status === 'complete' ? 'Regenerate' : 'Try again';
      regenerate.addEventListener('click', regenerateLastResponse);
      actions.appendChild(regenerate);
    }
    article.appendChild(actions);
  }

  function isLatestAssistant(messageId) {
    const conversation = activeConversation();
    if (!conversation) return false;
    const lastAssistant = conversation.messages.filter(message => message.role === 'assistant').slice(-1)[0];
    return Boolean(lastAssistant && lastAssistant.id === messageId);
  }

  async function copyMessage(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch (error) {
      button.textContent = 'Copy unavailable';
    }
    window.setTimeout(() => {
      button.textContent = 'Copy';
    }, 1400);
  }

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function appendInline(parent, text) {
    const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*/g;
    let cursor = 0;
    let match;
    while ((match = pattern.exec(text))) {
      parent.appendChild(document.createTextNode(text.slice(cursor, match.index)));
      if (match[1]) {
        let url;
        try {
          url = new URL(match[2], window.location.href);
        } catch (error) {
          url = null;
        }
        if (url && ['http:', 'https:'].includes(url.protocol)) {
          const link = document.createElement('a');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = match[1];
          parent.appendChild(link);
        } else {
          parent.appendChild(document.createTextNode(match[0]));
        }
      } else if (match[3]) {
        const strong = document.createElement('strong');
        strong.textContent = match[3];
        parent.appendChild(strong);
      } else if (match[4]) {
        const code = document.createElement('code');
        code.textContent = match[4];
        parent.appendChild(code);
      } else {
        const emphasis = document.createElement('em');
        emphasis.textContent = match[5];
        parent.appendChild(emphasis);
      }
      cursor = pattern.lastIndex;
    }
    parent.appendChild(document.createTextNode(text.slice(cursor)));
  }

  function renderTextBlocks(parent, text) {
    const lines = text.split('\n');
    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) {
        index += 1;
        continue;
      }

      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        const element = document.createElement(`h${heading[1].length}`);
        appendInline(element, heading[2]);
        parent.appendChild(element);
        index += 1;
        continue;
      }

      if (line.trim().startsWith('|') && index + 1 < lines.length &&
          /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
        const tableLines = [];
        while (index < lines.length && lines[index].trim().startsWith('|')) {
          tableLines.push(lines[index]);
          index += 1;
        }
        renderTable(parent, tableLines);
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const quote = document.createElement('blockquote');
        while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
          const paragraph = document.createElement('p');
          appendInline(paragraph, lines[index].replace(/^\s*>\s?/, ''));
          quote.appendChild(paragraph);
          index += 1;
        }
        parent.appendChild(quote);
        continue;
      }

      const listMatch = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
      if (listMatch) {
        const ordered = /^\s*\d+\./.test(line);
        const list = document.createElement(ordered ? 'ol' : 'ul');
        while (index < lines.length) {
          const itemMatch = lines[index].match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
          if (!itemMatch || /^\s*\d+\./.test(lines[index]) !== ordered) break;
          const item = document.createElement('li');
          appendInline(item, itemMatch[1]);
          list.appendChild(item);
          index += 1;
        }
        parent.appendChild(list);
        continue;
      }

      const paragraphLines = [];
      while (index < lines.length && lines[index].trim() &&
             !/^(#{1,4})\s+/.test(lines[index]) &&
             !/^\s*(?:[-*+]|\d+\.)\s+/.test(lines[index]) &&
             !/^\s*>/.test(lines[index])) {
        paragraphLines.push(lines[index]);
        index += 1;
      }
      const paragraph = document.createElement('p');
      appendInline(paragraph, paragraphLines.join(' '));
      parent.appendChild(paragraph);
    }
  }

  function renderTable(parent, lines) {
    const parseCells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
    const rows = lines.filter((_, index) => index !== 1).map(parseCells);
    if (!rows.length) return;
    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    rows[0].forEach(value => {
      const cell = document.createElement('th');
      appendInline(cell, value);
      headRow.appendChild(cell);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const body = document.createElement('tbody');
    rows.slice(1).forEach(row => {
      const tr = document.createElement('tr');
      row.forEach(value => {
        const cell = document.createElement('td');
        appendInline(cell, value);
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
    table.appendChild(body);
    parent.appendChild(table);
  }

  function highlightCode(value) {
    const escaped = escapeHtml(value);
    const tokenPattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:as|async|await|break|case|catch|class|const|continue|def|else|export|false|for|from|function|if|import|in|let|new|null|return|static|switch|this|throw|true|try|var|while|yield|int|double|void|bool|string|auto|return|std)\b|\b\d+(?:\.\d+)?\b)/g;
    let result = '';
    let cursor = 0;
    let match;
    while ((match = tokenPattern.exec(escaped))) {
      result += escaped.slice(cursor, match.index);
      const token = match[0];
      let kind = 'keyword';
      if (/^(["'`])/.test(token)) kind = 'string';
      else if (/^(\/\/|\/\*|#)/.test(token)) kind = 'comment';
      else if (/^\d/.test(token)) kind = 'number';
      result += `<span class="luxora-token-${kind}">${token}</span>`;
      cursor = tokenPattern.lastIndex;
    }
    return result + escaped.slice(cursor);
  }

  function renderMarkdown(container, text) {
    container.replaceChildren();
    const fence = /```([^\n`]*)\n([\s\S]*?)```/g;
    let cursor = 0;
    let match;
    while ((match = fence.exec(text))) {
      renderTextBlocks(container, text.slice(cursor, match.index));
      const pre = document.createElement('pre');
      const header = document.createElement('div');
      header.className = 'luxora-code-header';
      const language = document.createElement('span');
      language.textContent = match[1].trim() || 'code';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'luxora-code-copy';
      copy.textContent = 'Copy code';
      copy.addEventListener('click', () => copyMessage(match[2], copy));
      header.append(language, copy);
      const code = document.createElement('code');
      code.innerHTML = highlightCode(match[2]);
      pre.append(header, code);
      container.appendChild(pre);
      cursor = fence.lastIndex;
    }
    renderTextBlocks(container, text.slice(cursor));
  }

  function titleFromMessage(message) {
    const compact = message.replace(/\s+/g, ' ').trim();
    return compact.length > 39 ? `${compact.slice(0, 38)}…` : compact;
  }

  function updateMessage(message) {
    const container = document.getElementById('luxoraChatMessages');
    let article = container.querySelector(`[data-message-id="${message.id}"]`);
    if (!article) {
      article = createMessageElement(message);
      container.appendChild(article);
    } else {
      updateMessageElement(article, message);
    }
    container.scrollTop = container.scrollHeight;
  }

  function setBusy(busy) {
    const input = document.getElementById('luxoraChatInput');
    document.getElementById('luxoraSendButton').disabled = busy;
    input.disabled = busy;
    document.getElementById('luxoraStopButton').hidden = !busy;
    if (!busy) input.focus();
  }

  function setToolStatus(message) {
    const status = document.getElementById('luxoraToolStatus');
    status.textContent = message || '';
    status.hidden = !message;
  }

  function parseSseFrame(frame, onEvent) {
    let eventName = 'message';
    const dataLines = [];
    frame.replace(/\r/g, '').split('\n').forEach(line => {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
    });
    if (!dataLines.length) return;
    const data = dataLines.join('\n');
    if (data === '[DONE]') return;
    let payload;
    try {
      payload = JSON.parse(data);
    } catch (error) {
      throw new Error('Luxora received an invalid streaming response.');
    }
    onEvent(eventName, payload);
  }

  async function streamLuxoraReply(conversation, userMessage, assistantMessage, history) {
    const controller = new AbortController();
    state.request = controller;
    setBusy(true);
    setToolStatus('Connecting to your local Luxora AI…');
    try {
      const response = await fetch('/api/luxora/chat', {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: userMessage, history }),
        signal: controller.signal
      });
      if (!response.ok) {
        const raw = await response.text();
        let result;
        try {
          result = JSON.parse(raw);
        } catch (error) {
          throw new Error(`Luxora request failed with HTTP ${response.status}.`);
        }
        throw new Error(result.error || `Luxora request failed with HTTP ${response.status}.`);
      }
      if (!response.body) throw new Error('This browser does not support streamed AI responses.');

      setToolStatus('');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      const handleEvent = (eventName, payload) => {
        if (eventName === 'delta' && typeof payload.text === 'string') {
          setToolStatus('');
          assistantMessage.content += payload.text;
          updateMessage(assistantMessage);
        } else if (eventName === 'status') {
          setToolStatus(typeof payload.message === 'string' ? payload.message : '');
        } else if (eventName === 'done') {
          assistantMessage.sources = Array.isArray(payload.sources) ? payload.sources : [];
          assistantMessage.meta = {
            hotelDataUsed: Boolean(payload.hotel_data_used),
            ucsUsed: Boolean(payload.ucs_used),
            internetSearchUsed: Boolean(payload.internet_search_used),
            sourceCodeUsed: Boolean(payload.source_code_used)
          };
          assistantMessage.status = 'complete';
          completed = true;
          setToolStatus('');
          updateMessage(assistantMessage);
          renderConversationList();
        } else if (eventName === 'error') {
          throw new Error(payload.error || 'The AI provider could not complete this request.');
        }
      };

      while (true) {
        const result = await reader.read();
        buffer += decoder.decode(result.value || new Uint8Array(), { stream: !result.done });
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          parseSseFrame(frame, handleEvent);
        }
        if (result.done) break;
      }
      if (!completed) throw new Error('Luxora ended the response before it was complete.');
    } catch (error) {
      if (error.name === 'AbortError') {
        assistantMessage.status = 'stopped';
        assistantMessage.errorMessage = 'Response stopped.';
      } else {
        assistantMessage.status = 'error';
        assistantMessage.errorMessage = error.message || 'Luxora could not complete this request.';
      }
      updateMessage(assistantMessage);
      renderConversationList();
    } finally {
      state.request = null;
      setToolStatus('');
      setBusy(false);
    }
  }

  async function sendMessage(rawMessage) {
    if (state.request) return;
    const message = rawMessage.trim();
    if (!message) return;
    const conversation = ensureConversation();
    const history = conversation.messages
      .filter(item => item.status === 'complete' && (item.role === 'user' || item.role === 'assistant'))
      .slice(-20)
      .map(item => ({ role: item.role, content: item.content }));
    const userMessage = { id: state.nextMessageId++, role: 'user', content: message, status: 'complete' };
    const assistantMessage = {
      id: state.nextMessageId++,
      role: 'assistant',
      content: '',
      sources: [],
      status: 'streaming'
    };
    conversation.messages.push(userMessage, assistantMessage);
    if (conversation.title === 'New conversation') conversation.title = titleFromMessage(message);
    renderConversationList();
    renderConversation();
    document.getElementById('luxoraChatInput').value = '';
    await streamLuxoraReply(conversation, message, assistantMessage, history);
  }

  function regenerateLastResponse() {
    if (state.request) return;
    const conversation = activeConversation();
    if (!conversation || conversation.messages.length < 2) return;
    const assistant = conversation.messages[conversation.messages.length - 1];
    const user = conversation.messages[conversation.messages.length - 2];
    if (assistant.role !== 'assistant' || user.role !== 'user') return;
    const message = user.content;
    conversation.messages.splice(-2);
    renderConversation();
    renderConversationList();
    sendMessage(message);
  }

  async function refreshAiStatus() {
    const status = document.getElementById('luxoraAiStatus');
    try {
      const response = await fetch('/api/luxora/status', { headers: { Accept: 'application/json' } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Status request failed with HTTP ${response.status}.`);
      if (result.ai_configured) {
        status.textContent = `${result.provider === 'Ollama (local)' ? 'Local AI configured' : 'AI ready'} · ${result.model || 'Configured model'} · Web research available`;
        status.dataset.state = 'ready';
        status.title = `Provider: ${result.provider || 'OpenAI-compatible'}${result.model ? ` · Model: ${result.model}` : ''}`;
      } else {
        status.textContent = result.provider === 'Ollama (local)'
          ? 'Local Ollama unavailable'
          : 'AI provider not configured';
        status.dataset.state = 'error';
        status.title = result.configuration_error ||
          'Configure an AI provider in the project-root .env file, then restart the server.';
      }
    } catch (error) {
      status.textContent = 'AI connection unavailable';
      status.dataset.state = 'error';
      status.title = error.message || 'The AI status could not be checked.';
    }
  }

  function stopGenerating() {
    if (state.request) state.request.abort();
  }

  function bindEvents() {
    const form = document.getElementById('luxoraChatForm');
    const input = document.getElementById('luxoraChatInput');
    const workspace = document.getElementById('luxoraWorkspace');
    form.addEventListener('submit', event => {
      event.preventDefault();
      sendMessage(input.value);
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
    });
    document.getElementById('luxoraStopButton').addEventListener('click', stopGenerating);
    document.getElementById('luxoraNewChatButton').addEventListener('click', createConversation);
    document.getElementById('luxoraNewChatMobile').addEventListener('click', createConversation);
    document.getElementById('luxoraHistoryMobile').addEventListener('click', () => {
      workspace.classList.toggle('history-open');
    });
    document.querySelectorAll('[data-luxora-prompt]').forEach(button => {
      button.addEventListener('click', () => sendMessage(button.getAttribute('data-luxora-prompt')));
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderConversationList();
    refreshAiStatus();
  });
})();
