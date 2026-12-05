import { useEffect, useRef, useState } from "react";
import { formatClockTime } from "../../../shared/utils/date.js";
import MessageStatus, { getMessageStatus } from "./MessageStatus.jsx";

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
  onRetry,
  onEdit,
  onDelete,
}) {
  const status = mine ? getMessageStatus(message) : null;
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(message.body);
  const [saving, setSaving] = useState(false);
  const bubbleRef = useRef(null);
  const canManage = mine && !message.pending && !message.failed;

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

  const deleteMessage = () => {
    setMenuOpen(false);
    if (window.confirm("Delete this message?")) onDelete(message);
  };

  return (
    <div
      className={`message-row ${mine ? "mine" : "theirs"}${startsGroup ? " group-start" : ""}`}
    >
      <div
        ref={bubbleRef}
        className={`bubble${startsGroup ? " has-tail" : ""}${menuOpen ? " menu-open" : ""}`}
      >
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
              <div className="message-menu-heading">Message options</div>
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
              {canManage && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setEditBody(message.body);
                      setEditing(true);
                      setMenuOpen(false);
                    }}
                  >
                    <MenuIcon name="edit" />
                    <span>Edit</span>
                  </button>
                  <button type="button" role="menuitem" className="delete" onClick={deleteMessage}>
                    <MenuIcon name="delete" />
                    <span>Delete</span>
                  </button>
                </>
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
