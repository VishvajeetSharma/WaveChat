import { useEffect, useRef, useState } from "react";
import { formatClockTime } from "../../../shared/utils/date.js";
import MessageStatus, { getMessageStatus } from "./MessageStatus.jsx";

const MESSAGE_ACTION_WINDOW_MS = 6 * 60 * 60 * 1000;
const DELETED_MESSAGE_LABEL = "This message was deleted.";
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

function formatExactTime(value) {
  if (!value) return null;
  return new Date(value).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function MenuIcon({ name }) {
  const paths = {
    info: <><circle cx="8" cy="8" r="6.25" /><path d="M8 7.2v4M8 4.8h.01" /></>,
    reply: <><path d="M6 5 2.5 8.5 6 12" /><path d="M3 8.5h7a3.5 3.5 0 0 1 3.5 3.5v.5" /></>,
    edit: <><path d="m10.8 3.2 2 2L6 12l-2.5.5L4 10z" /><path d="M9.8 4.2 11.8 6.2" /></>,
    delete: <><path d="M3.5 5h9M6 5V3.5h4V5m1.5 0-.5 8H5l-.5-8M7 7.5v3M9 7.5v3" /></>,
  };

  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export default function MessageBubble({
  message,
  mine,
  startsGroup,
  replyToMessage,
  onRetry,
  onEdit,
  onDeleteForMe,
  onDeleteForEveryone,
  onReply,
  onReact,
}) {
  const status = mine ? getMessageStatus(message) : null;
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(message.body);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [reaction, setReaction] = useState(null);
  const bubbleRef = useRef(null);
  const persisted = Number.isInteger(message.id) && !message.pending && !message.failed;
  const withinActionWindow =
    new Date(message.created_at).getTime() + MESSAGE_ACTION_WINDOW_MS >= now;
  const canDeleteForMe = persisted;
  const canEdit =
    mine && persisted && withinActionWindow && !message.deleted_for_everyone_at;
  const canDeleteForEveryone = canEdit;

  useEffect(() => {
    if (!mine || !persisted || !Number.isFinite(new Date(message.created_at).getTime())) {
      return undefined;
    }

    const expiresAt = new Date(message.created_at).getTime() + MESSAGE_ACTION_WINDOW_MS;
    const delay = expiresAt - Date.now();
    if (delay <= 0) return undefined;

    const timer = setTimeout(() => setNow(Date.now()), delay + 1);
    return () => clearTimeout(timer);
  }, [message.created_at, mine, persisted]);

  useEffect(() => {
    if (!menuOpen && !infoOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!bubbleRef.current?.contains(event.target)) {
        setMenuOpen(false);
        setInfoOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setInfoOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen, infoOpen]);

  let detail;
  if (status === "read") detail = `Seen ${formatClockTime(message.read_at)}`;
  else if (status === "delivered") detail = `Delivered ${formatClockTime(message.delivered_at)}`;

  const saveEdit = async () => {
    const body = editBody.trim();
    if (!body || body === message.body || saving) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const saved = await onEdit(message.id, body);
      if (saved !== false) setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const deleteForMe = () => {
    setMenuOpen(false);
    if (window.confirm("Delete this message for you? The other person can still see it.")) {
      onDeleteForMe(message);
    }
  };

  const deleteForEveryone = () => {
    setMenuOpen(false);
    if (window.confirm("Delete this message for everyone? This cannot be undone.")) {
      onDeleteForEveryone(message);
    }
  };

  const react = async (emoji) => {
    setMenuOpen(false);
    const reactions = await onReact?.(message.id, emoji);
    const count = reactions?.find((item) => item.emoji === emoji)?.count || 0;
    setReaction(count > 0 ? { emoji, count } : null);
  };

  return (
    <div
      className={`message-row ${mine ? "mine" : "theirs"}${startsGroup ? " group-start" : ""}`}
    >
      <div
        ref={bubbleRef}
        className={`bubble${startsGroup ? " has-tail" : ""}${menuOpen ? " menu-open" : ""}`}
      >
        {replyToMessage && !message.deleted_for_everyone_at && (
          <div className="bubble-reply">
            <span className="bubble-reply-body">
              {replyToMessage.deleted_for_everyone_at
                ? DELETED_MESSAGE_LABEL
                : replyToMessage.body}
            </span>
          </div>
        )}
        {editing ? (
          <div className="message-edit">
            <textarea
              autoFocus
              value={editBody}
              onChange={(event) => setEditBody(event.target.value)}
              aria-label="Edit message"
              maxLength={4000}
            />
            <div className="message-edit-actions">
              <button type="button" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </button>
              <button type="button" onClick={saveEdit} disabled={saving || !editBody.trim()}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ) : message.deleted_for_everyone_at ? (
          <span className="deleted-message-body">{DELETED_MESSAGE_LABEL}</span>
        ) : (
          message.body
        )}
        {!editing && (
          <span className="bubble-meta">
            {message.edited_at && <span className="bubble-edited">edited</span>}
            <time className="bubble-time" dateTime={message.created_at}>
              {formatClockTime(message.created_at)}
            </time>
            {mine && (
              <MessageStatus
                status={status}
                detail={detail}
                onRetry={() => onRetry?.(message.clientId)}
              />
            )}
            {reaction && (
              <span className="bubble-reaction">
                {reaction.emoji} {reaction.count}
              </span>
            )}
          </span>
        )}

        <div className="message-menu-wrap">
          <button
            type="button"
            className="message-menu-trigger"
            aria-label="Message options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3.5 6 4.5 4 4.5-4" />
            </svg>
          </button>
          {menuOpen && (
            <div className="message-menu" role="menu">
              {persisted && !message.deleted_for_everyone_at && (
                <div className="message-menu-reactions" aria-label="Quick reactions">
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="reaction-pill-btn"
                      onClick={() => react(emoji)}
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              <div className="message-menu-heading">Message options</div>
              {persisted && !message.deleted_for_everyone_at && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onReply?.(message);
                    setMenuOpen(false);
                  }}
                >
                  <MenuIcon name="reply" />
                  <span>Reply</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setInfoOpen((open) => !open);
                  setMenuOpen(false);
                }}
              >
                <MenuIcon name="info" />
                <span>Info</span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setEditBody(message.body);
                    setEditing(true);
                    setMenuOpen(false);
                    setInfoOpen(false);
                  }}
                >
                  <MenuIcon name="edit" />
                  <span>Edit</span>
                </button>
              )}
              {canDeleteForMe && (
                <button type="button" role="menuitem" className="delete" onClick={deleteForMe}>
                  <MenuIcon name="delete" />
                  <span>Delete for me</span>
                </button>
              )}
              {canDeleteForEveryone && (
                <button
                  type="button"
                  role="menuitem"
                  className="delete"
                  onClick={deleteForEveryone}
                >
                  <MenuIcon name="delete" />
                  <span>Delete for everyone</span>
                </button>
              )}
            </div>
          )}
        </div>

        {infoOpen && (
          <div className="message-info" aria-label="Message information">
            <div className="message-info-header">
              <div className="message-info-heading">Message info</div>
              <button
                type="button"
                className="message-info-close"
                aria-label="Close message information"
                onClick={() => setInfoOpen(false)}
              >
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                  <path d="m4 4 8 8m0-8-8 8" />
                </svg>
              </button>
            </div>
            <div className="message-info-row">
              <span><i className="message-info-dot sent" />Sent</span>
              <time dateTime={message.created_at}>{formatExactTime(message.created_at)}</time>
            </div>
            {message.delivered_at && (
              <div className="message-info-row">
                <span><i className="message-info-dot delivered" />Delivered</span>
                <time dateTime={message.delivered_at}>{formatExactTime(message.delivered_at)}</time>
              </div>
            )}
            {message.read_at && (
              <div className="message-info-row">
                <span><i className="message-info-dot seen" />Seen</span>
                <time dateTime={message.read_at}>{formatExactTime(message.read_at)}</time>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
