import { useCallback, useEffect, useRef, useState } from "react";
import usePushSubscription from "../hooks/usePushSubscription.js";
import notificationApi from "../api/notification.api.js";

function snakePreferences(preferences) {
  return {
    desktopEnabled: preferences.desktop_enabled,
    messagePreviewsEnabled: preferences.message_previews_enabled,
    soundEnabled: preferences.sound_enabled,
    showWhenChatOpen: preferences.show_when_chat_open,
  };
}

export default function NotificationSettings() {
  const { permission, subscribed, busy, error: pushError, enable, disable } = usePushSubscription();
  const [preferences, setPreferences] = useState(null);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const bellRef = useRef(null);
  const settingsRef = useRef(null);
  const [dropdownPosition, setDropdownPosition] = useState(null);

  const updateDropdownPosition = useCallback(() => {
    const bell = bellRef.current;
    if (!bell) return;

    const bounds = bell.getBoundingClientRect();
    const top = Math.max(12, Math.min(bounds.bottom + 8, window.innerHeight - 160));
    const dropdownWidth = Math.min(380, window.innerWidth - 24);
    const left = Math.max(
      12,
      Math.min(bounds.right + 8, window.innerWidth - dropdownWidth - 12)
    );
    setDropdownPosition({
      top,
      left,
      maxHeight: Math.max(80, Math.min(520, window.innerHeight - top - 12)),
    });
  }, []);

  useEffect(() => {
    notificationApi.getPreferences().then(setPreferences).catch(() => setPreferences(null));
    notificationApi.unreadCount().then(setUnreadCount).catch(() => setUnreadCount(0));
  }, []);

  useEffect(() => {
    const handleLiveNotification = (event) => {
      setUnreadCount((count) => count + 1);
      if (open) {
        const detail = event.detail || {};
        setNotifications((items) => [
          {
            id: `live-${detail.senderId}-${Date.now()}`,
            sender_id: detail.senderId,
            title: detail.title || "New message",
            body: detail.body || "",
            is_read: false,
            created_at: detail.createdAt || new Date().toISOString(),
          },
          ...items,
        ]);
      }
    };
    window.addEventListener("wavechat:notification", handleLiveNotification);
    return () => window.removeEventListener("wavechat:notification", handleLiveNotification);
  }, [open]);

  useEffect(() => {
    const refreshNotificationHistory = async () => {
      try {
        setUnreadCount(await notificationApi.unreadCount());
      } catch (error) {
        console.error("Could not refresh notification count:", error);
      }

      if (open) {
        try {
          setNotifications(await notificationApi.list());
        } catch (error) {
          console.error("Could not refresh notifications:", error);
        }
      }
    };

    window.addEventListener("wavechat:notifications-refresh", refreshNotificationHistory);
    return () =>
      window.removeEventListener("wavechat:notifications-refresh", refreshNotificationHistory);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    updateDropdownPosition();

    const handleOutsideClick = (event) => {
      if (!settingsRef.current?.contains(event.target)) setOpen(false);
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [open, updateDropdownPosition]);

  const openHistory = async () => {
    if (open) {
      setOpen(false);
    } else {
      updateDropdownPosition();
      setOpen(true);
      try {
        setNotifications(await notificationApi.list());
      } catch (error) {
        console.error("Could not load notifications:", error);
      }
    }
  };

  const updatePreference = async (key, value) => {
    try {
      const updated = await notificationApi.updatePreferences({ [key]: value });
      setPreferences(updated);
    } catch (error) {
      console.error("Could not update notification preference:", error);
    }
  };

  const markAllRead = async () => {
    await notificationApi.markAllRead();
    setUnreadCount(0);
    setNotifications((items) =>
      items.map((item) => ({ ...item, is_read: true, read_at: new Date().toISOString() }))
    );
  };

  const preferenceValues = preferences ? snakePreferences(preferences) : null;

  return (
    <div className="notification-settings" ref={settingsRef}>
      <button
        ref={bellRef}
        type="button"
        className="notification-bell"
        onClick={openHistory}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
      </button>

      {open && (
        <div
          className="notification-dropdown"
          style={dropdownPosition}
          role="dialog"
          aria-label="Notifications"
        >
          <div className="notification-dropdown-header">
            <div>
              <span className="notification-eyebrow">Inbox</span>
              <strong>Notifications</strong>
            </div>
            <div className="notification-header-actions">
              {unreadCount > 0 && (
                <button className="mark-read-btn" type="button" onClick={markAllRead}>
                  Mark all read
                </button>
              )}
              <button
                className="notification-close"
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {notifications.length === 0 ? (
            <p className="notification-empty">No notifications yet</p>
          ) : (
            notifications.map((item) => (
              <button
                type="button"
                className={`notification-item${item.is_read ? "" : " unread"}`}
                key={item.id}
                onClick={async () => {
                  try {
                    await notificationApi.markRead(item.id);
                    setUnreadCount((count) => Math.max(0, count - (item.is_read ? 0 : 1)));
                    setNotifications((items) =>
                      items.map((notification) =>
                        notification.id === item.id
                          ? { ...notification, is_read: true }
                          : notification
                      )
                    );
                  } finally {
                    window.location.assign(`/chat/${item.sender_id}`);
                  }
                }}
              >
                <strong>{item.title}</strong>
                <span>{item.body}</span>
              </button>
            ))
          )}

          <div className="notification-controls">
            <div>
              <strong>Desktop notifications</strong>
              <span>
                {permission === "unsupported"
                  ? "Unavailable"
                  : permission === "denied"
                    ? "Blocked"
                    : subscribed
                      ? "Enabled"
                      : "Disabled"}
              </span>
            </div>
            <button
              type="button"
              disabled={busy || permission === "denied" || permission === "unsupported"}
              onClick={subscribed ? disable : enable}
            >
              {busy ? "Working..." : subscribed ? "Disable" : "Enable"}
            </button>
          </div>
          {pushError && <p className="notification-error" role="status">{pushError}</p>}

          {preferenceValues && (
            <div className="notification-preferences">
              <label>
                <input
                  type="checkbox"
                  checked={preferenceValues.desktopEnabled}
                  onChange={(event) =>
                    updatePreference("desktopEnabled", event.target.checked)
                  }
                />
                Desktop notifications
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={preferenceValues.messagePreviewsEnabled}
                  onChange={(event) =>
                    updatePreference("messagePreviewsEnabled", event.target.checked)
                  }
                />
                Message previews
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={preferenceValues.soundEnabled}
                  onChange={(event) => updatePreference("soundEnabled", event.target.checked)}
                />
                Notification sound
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={preferenceValues.showWhenChatOpen}
                  onChange={(event) =>
                    updatePreference("showWhenChatOpen", event.target.checked)
                  }
                />
                Notify while chat is open
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
