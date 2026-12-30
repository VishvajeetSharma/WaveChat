import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useChatSocket from "../hooks/useChatSocket.js";
import ContactList from "../components/ContactList.jsx";
import Conversation from "../components/Conversation.jsx";
import Avatar from "../../../shared/components/Avatar.jsx";
import WaveMark from "../../../shared/components/WaveMark.jsx";
import ThemeToggle from "../../../shared/components/ThemeToggle.jsx";
import Footer from "../../../shared/components/Footer.jsx";
import Modal from "../../../shared/components/Modal.jsx";
import PasswordInput from "../../../shared/components/PasswordInput.jsx";
import NotificationSettings from "../../notifications/components/NotificationSettings.jsx";
import chatApi from "../api/chat.api.js";
import notificationApi from "../../notifications/api/notification.api.js";

export default function ChatPage() {
  const { user, logout, changePassword, logoutAll } = useAuth();
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const {
    contacts,
    loadingContacts,
    activeId,
    setActiveId,
    messages,
    onlineIds,
    isTypingFromActive,
    sendMessage,
    retryMessage,
    updateMessage,
    deleteMessageForMe,
    deleteMessageForEveryone,
    setTyping,
    loadOlder,
    loadingOlder,
    hasMoreMessages,
    contactsError,
    messagesError,
    retryContacts,
    retryMessages,
    loadMoreContacts,
    loadingMoreContacts,
    hasMoreContacts,
  } = useChatSocket(user.id);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchUsers, setSearchUsers] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [hasSearchedUsers, setHasSearchedUsers] = useState(false);
  const [selectedSearchUser, setSelectedSearchUser] = useState(null);
  const [muted, setMuted] = useState(false);

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [logoutAllModalOpen, setLogoutAllModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [moderationBusy, setModerationBusy] = useState(false);

  const activeContact =
    contacts.find((c) => c.id === activeId) ||
    (selectedSearchUser?.id === activeId ? selectedSearchUser : null);

  useEffect(() => {
    if (!conversationId) {
      setActiveId(null);
      return;
    }
    const parsed = Number(conversationId);
    if (Number.isInteger(parsed) && parsed > 0) setActiveId(parsed);
  }, [conversationId, setActiveId]);

  const selectChat = (id) => navigate(`/chat/${id}`);

  useEffect(() => {
    if (!activeId) return;
    notificationApi
      .getPreferences()
      .then((preferences) =>
        setMuted(preferences.muted_conversation_ids?.includes(activeId) || false)
      )
      .catch(() => setMuted(false));
  }, [activeId]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchUsers([]);
      setHasSearchedUsers(false);
      setSearchingUsers(false);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const results = await chatApi.searchUsers(trimmed);
        if (!cancelled) {
          setSearchUsers(results || []);
          setHasSearchedUsers(true);
        }
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const runUserSearch = async (event) => {
    event?.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchUsers([]);
      setHasSearchedUsers(false);
      return;
    }
    setSearchingUsers(true);
    try {
      const results = await chatApi.searchUsers(trimmed);
      setSearchUsers(results || []);
      setHasSearchedUsers(true);
    } finally {
      setSearchingUsers(false);
    }
  };

  const clearUserSearch = () => {
    setSearchQuery("");
    setSearchUsers([]);
    setHasSearchedUsers(false);
  };

  const startChat = (other) => {
    setSelectedSearchUser(other);
    clearUserSearch();
    navigate(`/chat/${other.id}`);
  };

  const toggleMute = async () => {
    const preferences = await notificationApi.getPreferences();
    const ids = preferences.muted_conversation_ids || [];
    const next = muted ? ids.filter((id) => id !== activeId) : [...ids, activeId];
    await notificationApi.updatePreferences({ mutedConversationIds: next });
    setMuted(!muted);
  };

  const confirmBlock = async () => {
    if (!activeId) return;
    setModerationBusy(true);
    try {
      await chatApi.blockUser(activeId);
      setBlockModalOpen(false);
    } finally {
      setModerationBusy(false);
    }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    const trimmed = reportReason.trim();
    if (!activeId || !trimmed) return;
    setModerationBusy(true);
    try {
      await chatApi.reportUser(activeId, trimmed);
      setReportReason("");
      setReportModalOpen(false);
    } finally {
      setModerationBusy(false);
    }
  };

  const openPasswordModal = () => {
    setAccountMenuOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setPasswordError("");
    setPasswordSuccess("");
    setPasswordModalOpen(true);
  };

  const submitPasswordChange = async (event) => {
    event.preventDefault();
    if (!currentPassword || !newPassword) return;
    setPasswordError("");
    setPasswordSuccess("");
    setSavingPassword(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      if (result.ok) {
        setPasswordSuccess("Password updated successfully.");
        setCurrentPassword("");
        setNewPassword("");
      } else {
        setPasswordError(result.error || "Could not change password.");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const confirmLogoutAll = async () => {
    setModerationBusy(true);
    try {
      await logoutAll();
    } finally {
      setModerationBusy(false);
      setLogoutAllModalOpen(false);
    }
  };

  return (
    // On narrow screens only one pane shows at a time: `in-chat` swaps the list for the chat.
    <div className={`app-shell${activeContact ? " in-chat" : ""}`}>
      <div className="sidebar">
        <div className="sidebar-header">
          <div className="brand">
            <WaveMark full size={170} />
          </div>
          <div className="sidebar-actions">
            <NotificationSettings />
            <ThemeToggle />
          </div>
        </div>

        <div className="user-search">
          <form className="user-search-form" onSubmit={runUserSearch}>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" />
            </svg>
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search or start new chat"
              aria-label="Search username"
            />
            {searchQuery && (
              <button
                type="button"
                className="user-search-clear"
                onClick={clearUserSearch}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </form>
        </div>

        {contactsError && (
          <div className="message-action-error sidebar-error" role="alert">
            <span>{contactsError}</span>
            <button
              type="button"
              className="retry-btn"
              onClick={() => retryContacts().catch(() => {})}
            >
              Retry
            </button>
          </div>
        )}

        {searchQuery.trim() ? (
          <div className="contact-list" aria-label="Search results">
            {searchingUsers && !hasSearchedUsers ? (
              <div className="empty-contacts">Searching…</div>
            ) : hasSearchedUsers && searchUsers.length === 0 ? (
              <div className="empty-contacts">
                No users found for "{searchQuery.trim()}".
              </div>
            ) : (
              searchUsers.map((other) => {
                const online = onlineIds.has(other.id);
                return (
                  <div
                    key={other.id}
                    className={`contact${activeId === other.id ? " active" : ""}`}
                    onClick={() => startChat(other)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        startChat(other);
                      }
                    }}
                  >
                    <Avatar name={other.username} online={online} />
                    <div className="contact-info">
                      <div className="contact-name-row">
                        <span className="contact-name">{other.username}</span>
                      </div>
                      <div className="contact-preview-row">
                        <span className="contact-preview">
                          {online ? "Online" : "Start a conversation"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          !loadingContacts && (
            <ContactList
              contacts={contacts}
              activeId={activeId}
              onSelect={selectChat}
              onlineIds={onlineIds}
              onLoadMore={loadMoreContacts}
              loadingMore={loadingMoreContacts}
              hasMore={hasMoreContacts}
            />
          )
        )}

        <div className="sidebar-bottom">
          <div className="me-row">
            <Avatar name={user.username} size="sm" />
            <div className="me-details">
              <span className="me-label">Signed in as</span>
              <span className="me-username">{user.username}</span>
            </div>
            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button
                type="button"
                className="account-menu-btn"
                onClick={() => setAccountMenuOpen((open) => !open)}
                aria-label="Account settings"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
              >
                <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
                  <circle cx="10" cy="4.5" r="1.4" />
                  <circle cx="10" cy="10" r="1.4" />
                  <circle cx="10" cy="15.5" r="1.4" />
                </svg>
              </button>
              {accountMenuOpen && (
                <div className="account-menu" role="menu">
                  <button type="button" role="menuitem" onClick={openPasswordModal}>
                    Change password
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="danger"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setLogoutAllModalOpen(true);
                    }}
                  >
                    Log out all devices
                  </button>
                </div>
              )}
            </div>
            <button className="logout-btn" onClick={logout}>
              Sign out
            </button>
          </div>
          <Footer />
        </div>
      </div>

      <Conversation
        contact={activeContact}
        messages={messages}
        currentUserId={user.id}
        online={onlineIds.has(activeId)}
        typing={isTypingFromActive}
        onSend={sendMessage}
        onRetry={retryMessage}
        onEditMessage={updateMessage}
        onDeleteForMe={deleteMessageForMe}
        onDeleteForEveryone={deleteMessageForEveryone}
        onTyping={setTyping}
        onBack={() => navigate("/")}
        onLoadOlder={loadOlder}
        loadingOlder={loadingOlder}
        hasMore={hasMoreMessages}
        messagesError={messagesError}
        onRetryMessages={retryMessages}
        onReact={(messageId, emoji) => chatApi.addReaction(messageId, emoji)}
        onMute={toggleMute}
        muted={muted}
        onBlock={() => setBlockModalOpen(true)}
        onReport={() => {
          setReportReason("");
          setReportModalOpen(true);
        }}
        onSearchMessages={(query) => chatApi.searchMessages(query, activeId)}
      />

      <Modal
        open={passwordModalOpen}
        title="Change password"
        onClose={() => setPasswordModalOpen(false)}
      >
        <form onSubmit={submitPasswordChange}>
          {passwordError && <div className="form-error">{passwordError}</div>}
          {passwordSuccess && <div className="form-success">{passwordSuccess}</div>}
          <div className="field">
            <label htmlFor="current-password">Current password</label>
            <PasswordInput
              id="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="new-password">New password</label>
            <PasswordInput
              id="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPasswordModalOpen(false)}
            >
              Close
            </button>
            <button
              type="submit"
              className="btn-primary modal-submit"
              disabled={savingPassword || !currentPassword || !newPassword}
            >
              {savingPassword ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={logoutAllModalOpen}
        title="Log out from all devices"
        onClose={() => setLogoutAllModalOpen(false)}
      >
        <p className="modal-copy">
          This will sign you out on every browser and device currently logged in to your account.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setLogoutAllModalOpen(false)}
            disabled={moderationBusy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={confirmLogoutAll}
            disabled={moderationBusy}
          >
            {moderationBusy ? "Signing out…" : "Log out all"}
          </button>
        </div>
      </Modal>

      <Modal
        open={blockModalOpen}
        title={`Block ${activeContact?.username || "user"}`}
        onClose={() => setBlockModalOpen(false)}
      >
        <p className="modal-copy">
          Blocked users won't be able to send you messages or start new conversations with you.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setBlockModalOpen(false)}
            disabled={moderationBusy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={confirmBlock}
            disabled={moderationBusy}
          >
            {moderationBusy ? "Blocking…" : "Block user"}
          </button>
        </div>
      </Modal>

      <Modal
        open={reportModalOpen}
        title={`Report ${activeContact?.username || "user"}`}
        onClose={() => setReportModalOpen(false)}
      >
        <form onSubmit={submitReport}>
          <div className="field">
            <label htmlFor="report-reason">Reason for reporting</label>
            <textarea
              id="report-reason"
              className="modal-textarea"
              rows={3}
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
              placeholder="Describe what happened…"
              maxLength={500}
              required
              autoFocus
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setReportModalOpen(false)}
              disabled={moderationBusy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-danger"
              disabled={moderationBusy || !reportReason.trim()}
            >
              {moderationBusy ? "Submitting…" : "Submit report"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
