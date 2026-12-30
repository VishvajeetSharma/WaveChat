import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatDayLabel } from "../../../shared/utils/date.js";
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
  onReply,
  onReact,
}) {
  const [draft, setDraft] = useState("");
  const [messageActionError, setMessageActionError] = useState("");
  const [sendError, setSendError] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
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

  // Fresh draft per conversation.
  useEffect(() => {
    setDraft("");
  }, [contact?.id]);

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

  const handleReply = (message) => setReplyingTo(message);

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
          <div className="conversation-title">{contact.username}</div>
          <div
            className={`conversation-status${typing ? " typing" : online ? " online" : ""}`}
            aria-live="polite"
          >
            {typing ? "typing…" : online ? "Online" : "Offline"}
          </div>
          <button type="button" onClick={onMute}>{muted ? "Unmute" : "Mute"}</button>
          <button type="button" onClick={onBlock}>Block</button>
          <button type="button" onClick={onReport}>Report</button>
        </div>
      </div>

      <div className="message-list" ref={listRef} onScroll={handleScroll}>
        {messagesError && (
          <div className="message-action-error" role="alert">
            {messagesError}
            <button
              type="button"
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

          return (
            <div key={m.clientId || m.id}>
              {showDivider && <div className="day-divider">{day}</div>}
              <MessageBubble
                message={m}
                mine={m.sender_id === currentUserId}
                startsGroup={startsGroup}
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

      <div className="composer">
        {replyingTo && (
          <div className="reply-preview">
            Replying to {replyingTo.body}
            <button type="button" onClick={() => setReplyingTo(null)}>×</button>
          </div>
        )}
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
  );
}
