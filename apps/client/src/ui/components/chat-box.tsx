import {
  memo,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import {
  type ChatMessage,
  type ChatSendInput,
  formatChatTimestamp,
  CHAT_MAX_LENGTH,
} from '@aetheria/shared';
import { gameBridge } from '../../game/managers/game-bridge';
import type { WorldConnection } from '../../game/networking/world-connection';

export const ChatBox = memo(function ChatBox({
  connection,
  inParty,
}: {
  connection: WorldConnection | null;
  inParty: boolean;
}) {
  const messages: ChatMessage[] =
    useSyncExternalStore(
      gameBridge.subscribe,
      () => gameBridge.getSnapshot().chatMessages,
    ) ?? [];
  const records = useSyncExternalStore(
    gameBridge.subscribe,
    () => gameBridge.getSnapshot().activityLog,
  ) ?? [];

  const [channel, setChannel] = useState<ChatSendInput['channel']>('local');
  const [filter, setFilter] = useState<'all' | ChatSendInput['channel']>('all');
  const [showRecords, setShowRecords] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [minimized, setMinimized] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth <= 850;
    }
    return false;
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const latestEntryId = showRecords ? records.at(-1)?.revision : messages.at(-1)?.id;

  useEffect(() => {
    const history = messagesRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, [latestEntryId, minimized, showRecords, filter, inParty]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const input = inputRef.current;
      const active = document.activeElement;
      if (event.key === 'Escape' && input && active === input) {
        input.blur();
        return;
      }
      if (
        !input ||
        active === input ||
        event.key !== 'Enter' ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        gameBridge.getSnapshot().inputBlocked
      )
        return;
      if (
        active instanceof HTMLElement &&
        (active.closest(
          'input, textarea, select, [contenteditable=true], [role="dialog"]',
        ) ||
          (active.closest('button, a[href]') &&
            active.matches(':focus-visible')))
      )
        return;
      event.preventDefault();
      input.focus({ preventScroll: true });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeFilter = filter === 'party' && !inParty ? 'all' : filter;
  const selectedChannel = activeFilter === 'all' ? channel : activeFilter;
  const effectiveChannel =
    selectedChannel === 'party' && !inParty ? 'local' : selectedChannel;
  const channelLabel =
    effectiveChannel === 'party'
      ? 'Grupo'
      : effectiveChannel === 'global'
        ? 'Geral'
        : 'Local';

  const handleSend = () => {
    let text = inputText.trim();
    if (!text || !connection) {
      inputRef.current?.blur();
      return;
    }

    let targetChannel = effectiveChannel;
    if (text.startsWith('/g ') || text.startsWith('/geral ')) {
      targetChannel = 'global';
      text = text.replace(/^\/(g|geral)\s+/, '').trim();
    } else if (text.startsWith('/l ') || text.startsWith('/local ')) {
      targetChannel = 'local';
      text = text.replace(/^\/(l|local)\s+/, '').trim();
    } else if (text.startsWith('/p ') || text.startsWith('/grupo ')) {
      targetChannel = 'party';
      text = text.replace(/^\/(p|grupo)\s+/, '').trim();
    }

    if (!text) {
      setInputText('');
      inputRef.current?.blur();
      return;
    }

    setChannel(targetChannel);
    if (filter !== 'all') {
      setFilter(targetChannel);
    }

    connection.sendChat(text, targetChannel);
    setInputText('');
    inputRef.current?.blur();
  };

  const filteredMessages = messages.filter((msg) => {
    return (
      activeFilter === 'all' ||
      msg.channel === activeFilter ||
      msg.channel === 'system'
    );
  });
  const chooseTab = (
    event: MouseEvent<HTMLButtonElement>,
    tab: typeof filter,
  ) => {
    setShowRecords(false);
    setFilter(tab);
    if (tab !== 'all') setChannel(tab);
    if (event.detail > 0) event.currentTarget.blur();
  };

  return (
    <div
      className={`hud-chat-box${isFocused ? ' focused' : ''}`}
      data-testid="hud-chat-box"
      aria-label="Caixa de Chat"
    >
      {/* Cabeçalho do Chat */}
      <div className="chat-header">
        <div className="chat-tabs">
          <button
            type="button"
            className={!showRecords && activeFilter === 'all' ? 'active' : ''}
            onClick={(event) => chooseTab(event, 'all')}
            title="Exibir todas as mensagens"
          >
            Todos
          </button>
          {inParty && (
            <button
              type="button"
              className={!showRecords && activeFilter === 'party' ? 'active' : ''}
              onClick={(event) => chooseTab(event, 'party')}
              title="Chat privado do grupo"
            >
              Grupo
            </button>
          )}
          <button
            type="button"
            className={!showRecords && filter === 'local' ? 'active' : ''}
            onClick={(event) => chooseTab(event, 'local')}
            title="Exibir e falar no canal local (mapa atual)"
          >
            Local
          </button>
          <button
            type="button"
            className={!showRecords && filter === 'global' ? 'active' : ''}
            onClick={(event) => chooseTab(event, 'global')}
            title="Exibir e falar no canal geral (todo o servidor)"
          >
            Geral
          </button>
          <button
            type="button"
            className={showRecords ? 'active' : ''}
            aria-pressed={showRecords}
            onClick={(event) => {
              setShowRecords(true);
              setMinimized(false);
              if (event.detail > 0) event.currentTarget.blur();
            }}
            title="Seus ganhos de XP, ouro e itens"
          >
            Registros
          </button>
        </div>
        <button
          type="button"
          className="chat-toggle-btn"
          onClick={(event) => {
            setMinimized(!minimized);
            if (event.detail > 0) event.currentTarget.blur();
          }}
          aria-label={minimized ? 'Expandir chat' : 'Minimizar chat'}
          aria-expanded={!minimized}
          title={minimized ? 'Expandir chat' : 'Minimizar chat'}
        >
          {minimized ? '▲' : '▼'}
        </button>
      </div>

      {/* Lista de Mensagens */}
      {!minimized && (
        <div
          ref={messagesRef}
          className="chat-body"
          role="log"
          aria-live="polite"
          aria-label={showRecords ? 'Registros de ganhos' : 'Mensagens do chat'}
        >
          {showRecords ? (
            records.length ? records.map(({ revision, createdAt, text }) => (
              <div key={revision} className="chat-line channel-records">
                <span className="chat-time">[{formatChatTimestamp(createdAt)}]</span>
                <span className="chat-text">{text}</span>
              </div>
            )) : <div className="chat-empty">Nenhum ganho registrado nesta sessão.</div>
          ) : filteredMessages.length === 0 ? (
            <div className="chat-empty">Nenhuma mensagem recente.</div>
          ) : (
            filteredMessages.map((m) => (
              <div key={m.id} className={`chat-line channel-${m.channel}`}>
                <span className="chat-time">
                  [{formatChatTimestamp(m.createdAt)}]
                </span>
                <span className={`chat-badge ${m.channel}`}>
                  {m.channel === 'local'
                    ? '[Local]'
                    : m.channel === 'global'
                      ? '[Geral]'
                      : m.channel === 'party'
                        ? '[Grupo]'
                        : '[Sistema]'}
                </span>
                <span className="chat-author">{m.author}:</span>
                <span className="chat-text">{m.text}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Barra de Entrada / Digitação */}
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <button
          type="button"
          className={`chat-channel-selector ${effectiveChannel}`}
          onClick={() => inputRef.current?.focus({ preventScroll: true })}
          aria-label={`Escrever no chat ${channelLabel}`}
          title={`Escrever no chat ${channelLabel}`}
        >
          {channelLabel}
        </button>
        <input
          ref={inputRef}
          type="text"
          className="chat-input"
          aria-label="Mensagem do chat"
          value={inputText}
          maxLength={CHAT_MAX_LENGTH}
          placeholder={
            effectiveChannel === 'party'
              ? 'Falar com o grupo…'
              : effectiveChannel === 'global'
                ? 'Falar no chat Geral... (ou /l para local)'
                : 'Falar no chat Local... (ou /g para geral)'
          }
          onChange={(e) => setInputText(e.target.value)}
          onFocus={() => {
            setShowRecords(false);
            setIsFocused(true);
            setMinimized(false);
          }}
          onBlur={() => setIsFocused(false)}
        />
        <button
          type="submit"
          className="chat-send-btn"
          disabled={!inputText.trim() || !connection}
          aria-label="Enviar mensagem"
          title="Enviar mensagem"
        >
          ➤
        </button>
      </form>
    </div>
  );
});
