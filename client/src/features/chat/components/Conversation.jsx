import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatClockTime, formatDayLabel } from "../../../shared/utils/date.js";
import Avatar from "../../../shared/components/Avatar.jsx";
import WaveMark from "../../../shared/components/WaveMark.jsx";
import MessageBubble from "./MessageBubble.jsx";

const GROUP_GAP_MS = 5 * 60 * 1000;

export default function Conversation({
  contact,
  messages,
  currentUserId,
  online,
  typing,
  onSend,
  onRetry,
  onEditMessage,
  onDeleteForMe,
  onDeleteForEveryone,
  onTyping,
  onBack,
  onLoadOlder,
  loadingOlder,
  hasMore,
  messagesError,
  onRetryMessages,
  onMute,
  muted,
  onBlock,
  onReport,
  onReact,
  onSearchMessages,
}) {
  const [draft, setDraft] = useState("");
  const [messageActionError, setMessageActionError] = useState("");
  const [sendError, setSendError] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const headerMenuRef = useRef(null);
  const typingTimeout = useRef(null);
  const nearBottomRef = useRef(true);
  const hasScrolledRef = useRef(false);
  const justSentRef = useRef(false);
  const previousContactRef = useRef(null);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const changedContact = previousContactRef.current !== contact?.id;
    previousContactRef.current = contact?.id;
    if (changedContact) {
      el.scrollTop = el.scrollHeight;
      hasScrolledRef.current = true;
      nearBottomRef.current = true;
      return;
    }
    if (justSentRef.current || !hasScrolledRef.current || nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      nearBottomRef.current = true;
    }
    justSentRef.current = false;
    hasScrolledRef.current = true;
  }, [messages, typing, contact?.id]);

  useEffect(() => () => clearTimeout(typingTimeout.current), []);

  // Grow the textarea with its content (up to the CSS max-height).
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, contact?.id]);

  // Fresh draft, reply, and search state per conversation.
  useEffect(() => {
    setDraft("");
    setReplyingTo(null);
    setSendError("");
    setMessageActionError("");
    setHeaderMenuOpen(false);
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults([]);
    setHasSearched(false);
  }, [contact?.id]);

  useEffect(() => {
    if (!headerMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!headerMenuRef.current?.contains(event.target)) {
        setHeaderMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setHeaderMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [headerMenuOpen]);

  useEffect(() => {
    const handleReply = (event) => setReplyingTo(event.detail);
    window.addEventListener("wavechat:reply", handleReply);
    return () => window.removeEventListener("wavechat:reply", handleReply);
  }, []);

  const handleChange = (e) => {
    setDraft(e.target.value);
    onTyping(true);
    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => onTyping(false), 1200);
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSendError("");
    justSentRef.current = true;
    try {
      await onSend(trimmed, replyingTo?.id);
      setDraft("");
      onTyping(false);
      clearTimeout(typingTimeout.current);
      setReplyingTo(null);
    } catch (error) {
      setSendError(error.message || "Could not send message");
    }
  };

  const handleEditMessage = async (messageId, body) => {
    setMessageActionError("");
    try {
      await onEditMessage(messageId, body);
      return true;
    } catch (error) {
      setMessageActionError(error.message);
      return false;
    }
  };

  const handleDeleteForMe = async (message) => {
    setMessageActionError("");
    try {
      await onDeleteForMe(message);
    } catch (error) {
      setMessageActionError(error.message);
    }
  };

  const handleDeleteForEveryone = async (message) => {
    setMessageActionError("");
    try {
      await onDeleteForEveryone(message);
    } catch (error) {
      setMessageActionError(error.message);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleReply = (message) => {
    setReplyingTo(message);
    inputRef.current?.focus();
  };

  const handleSearchSubmit = async (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || !onSearchMessages) return;
    setSearching(true);
    try {
      const results = await onSearchMessages(trimmed);
      setSearchResults(results || []);
      setHasSearched(true);
    } finally {
      setSearching(false);
    }
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 80;
  };

  const handleLoadOlder = async () => {
    const el = listRef.current;
    if (!el) return;
    const oldHeight = el.scrollHeight;
    const oldTop = el.scrollTop;
    try {
      await onLoadOlder();
    } catch {
      // The message load error banner is rendered by the parent.
    }
    requestAnimationFrame(() => {
      el.scrollTop = oldTop + (el.scrollHeight - oldHeight);
    });
  };

  if (!contact) {
    return (
      <div className="no-conversation">
        <WaveMark full size={260} />
        <p>Pick someone from the list to start a conversation.</p>
      </div>
    );
  }

  let lastDay = null;

  return (
    <div className="conversation">
      <div className="conversation-header">
        <button type="button" className="back-btn" onClick={onBack} aria-label="Back to chats">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        <Avatar name={contact.username} />
        <div className="conversation-who">
          <div className="conversation-title-row">
            <span className="conversation-title">{contact.username}</span>
            {muted && (
              <span className="muted-pill" title="Notifications muted" aria-label="Muted">
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 6.5a4 4 0 0 0-6.8-2.8M4 6.5c0 3.5-1.5 4-1.5 4.5h9M6.7 13a1.5 1.5 0 0 0 2.6 0M2 2l12 12" />
                </svg>
              </span>
            )}
          </div>
          <div
            className={`conversation-status${typing ? " typing" : online ? " online" : ""}`}
            aria-live="polite"
          >
            {typing ? "typing…" : online ? "Online" : "Offline"}
          </div>
        </div>
        <div className="conversation-actions">
          <button
            type="button"
            className={`header-icon-btn${searchOpen ? " active" : ""}`}
            onClick={() => setSearchOpen((open) => !open)}
            aria-label="Search messages"
            aria-expanded={searchOpen}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" />
            </svg>
          </button>
          <div className="conversation-menu-wrap" ref={headerMenuRef}>
            <button
              type="button"
              className={`header-icon-btn${headerMenuOpen ? " active" : ""}`}
              onClick={() => setHeaderMenuOpen((open) => !open)}
              aria-label="Conversation options"
              aria-haspopup="menu"
              aria-expanded={headerMenuOpen}
            >
              <svg viewBox="0 0 20 20" width="17" height="17" fill="currentColor" aria-hidden="true">
                <circle cx="10" cy="4.5" r="1.4" />
                <circle cx="10" cy="10" r="1.4" />
                <circle cx="10" cy="15.5" r="1.4" />
              </svg>
            </button>
            {headerMenuOpen && (
              <div className="conversation-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onMute?.();
                  }}
                >
                  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 6.5a4 4 0 0 0-8 0c0 3.5-1.5 4-1.5 4.5h11s-1.5-1-1.5-4.5M6.7 13a1.5 1.5 0 0 0 2.6 0" />
                    {!muted && <path d="m2 2 12 12" />}
                  </svg>
                  <span>{muted ? "Unmute notifications" : "Mute notifications"}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onBlock?.();
                  }}
                >
                  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" />
                    <path d="m3.8 3.8 8.4 8.4" />
                  </svg>
                  <span>Block user</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onReport?.();
                  }}
                >
                  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 2.5v11M3.5 3h8l-1.5 3 1.5 3h-8" />
                  </svg>
                  <span>Report user</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {searchOpen && (
        <div className="conversation-search-panel">
          <form className="conversation-search-bar" onSubmit={handleSearchSubmit}>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={`Search in chat with ${contact.username}`}
              aria-label="Search messages in conversation"
              autoFocus
            />
            <button type="submit" className="search-submit-btn" disabled={searching || !searchQuery.trim()}>
              {searching ? "…" : "Search"}
            </button>
            <button
              type="button"
              className="search-close-btn"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery("");
                setSearchResults([]);
                setHasSearched(false);
              }}
              aria-label="Close search"
            >
              ×
            </button>
          </form>
          {hasSearched && (
            <div className="conversation-search-results">
              {searchResults.length === 0 ? (
                <div className="search-empty">No matching messages found.</div>
              ) : (
                searchResults.map((item) => (
                  <div key={item.id} className="search-result-item">
                    <span className="search-result-body">{item.body}</span>
                    {item.created_at && (
                      <time className="search-result-time">{formatClockTime(item.created_at)}</time>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="message-list" ref={listRef} onScroll={handleScroll}>
        {messagesError && (
          <div className="message-action-error" role="alert">
            <span>{messagesError}</span>
            <button
              type="button"
              className="retry-btn"
              onClick={() => onRetryMessages().catch(() => {})}
            >
              Retry
            </button>
          </div>
        )}
        {sendError && (
          <div className="message-action-error" role="alert">
            {sendError}
          </div>
        )}
        {hasMore && (
          <button type="button" className="load-older-btn" onClick={handleLoadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}
        {messageActionError && (
          <div className="message-action-error" role="alert">
            {messageActionError}
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const day = formatDayLabel(m.created_at);
          const showDivider = day !== lastDay;
          lastDay = day;

          const startsGroup =
            showDivider ||
            !prev ||
            prev.sender_id !== m.sender_id ||
            new Date(m.created_at) - new Date(prev.created_at) > GROUP_GAP_MS;

          const replyToMessage = m.reply_to_id
            ? messages.find((item) => item.id === m.reply_to_id)
            : null;

          return (
            <div key={m.clientId || m.id}>
              {showDivider && <div className="day-divider">{day}</div>}
              <MessageBubble
                message={m}
                mine={m.sender_id === currentUserId}
                startsGroup={startsGroup}
                replyToMessage={replyToMessage}
                onRetry={onRetry}
                onEdit={handleEditMessage}
                onDeleteForMe={handleDeleteForMe}
                onDeleteForEveryone={handleDeleteForEveryone}
                onReply={handleReply}
                onReact={onReact}
              />
            </div>
          );
        })}

        {typing && (
          <div className="message-row theirs group-start">
            <div className="bubble has-tail typing-bubble" aria-hidden="true">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        )}
      </div>

      <div className="composer-wrap">
        {replyingTo && (
          <div className="reply-preview">
            <div className="reply-preview-text">
              <span className="reply-preview-label">Replying to</span>
              <span className="reply-preview-body">{replyingTo.body}</span>
            </div>
            <button
              type="button"
              className="reply-preview-close"
              onClick={() => setReplyingTo(null)}
              aria-label="Cancel reply"
            >
              ×
            </button>
          </div>
        )}
        <div className="composer">
          <textarea
            ref={inputRef}
            rows={1}
            placeholder={`Message ${contact.username}`}
            value={draft}
            maxLength={4000}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            aria-label={`Message ${contact.username}`}
          />
          <button
            type="button"
            className="send-btn"
            onClick={handleSend}
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M3.4 20.4 21.2 12.7a.8.8 0 0 0 0-1.4L3.4 3.6a.8.8 0 0 0-1.1.9L4 10.8l9 1.2-9 1.2-1.7 6.3a.8.8 0 0 0 1.1.9Z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
