import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useChatSocket from "../hooks/useChatSocket.js";
import ContactList from "../components/ContactList.jsx";
import Conversation from "../components/Conversation.jsx";
import Avatar from "../../../shared/components/Avatar.jsx";
import WaveMark from "../../../shared/components/WaveMark.jsx";
import ThemeToggle from "../../../shared/components/ThemeToggle.jsx";
import Footer from "../../../shared/components/Footer.jsx";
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
  const [selectedSearchUser, setSelectedSearchUser] = useState(null);
  const [messageSearch, setMessageSearch] = useState("");
  const [messageResults, setMessageResults] = useState([]);
  const [muted, setMuted] = useState(false);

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
    notificationApi.getPreferences().then((preferences) =>
      setMuted(preferences.muted_conversation_ids?.includes(activeId) || false)
    );
  }, [activeId]);

  const runUserSearch = async () => {
    setSearchUsers(await chatApi.searchUsers(searchQuery));
  };

  const startChat = (other) => {
    setSelectedSearchUser(other);
    navigate(`/chat/${other.id}`);
  };

  const runMessageSearch = async () => {
    setMessageResults(await chatApi.searchMessages(messageSearch, activeId));
  };

  const toggleMute = async () => {
    const preferences = await notificationApi.getPreferences();
    const ids = preferences.muted_conversation_ids || [];
    const next = muted ? ids.filter((id) => id !== activeId) : [...ids, activeId];
    await notificationApi.updatePreferences({ mutedConversationIds: next });
    setMuted(!muted);
  };

  const blockCurrent = async () => {
    if (!activeId || !window.confirm("Block this user?")) return;
    await chatApi.blockUser(activeId);
  };

  const reportCurrent = async () => {
    const reason = window.prompt("Why are you reporting this user?");
    if (!activeId || !reason) return;
    await chatApi.reportUser(activeId, reason);
  };

  const changePasswordUi = async () => {
    const currentPassword = window.prompt("Current password");
    const newPassword = window.prompt("New password");
    if (!currentPassword || !newPassword) return;
    const result = await changePassword(currentPassword, newPassword);
    window.alert(result.ok ? "Password changed" : result.error);
  };

  const logoutAllUi = async () => {
    if (!window.confirm("Log out from all devices?")) return;
    await logoutAll();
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

        {!loadingContacts && (
          <ContactList
            contacts={contacts}
            activeId={activeId}
            onSelect={selectChat}
            onlineIds={onlineIds}
            onLoadMore={loadMoreContacts}
            loadingMore={loadingMoreContacts}
            hasMore={hasMoreContacts}
          />
        )}
        <div className="user-search">
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search username"
          />
          <button type="button" onClick={runUserSearch}>Search</button>
          {searchUsers.map((other) => (
            <button type="button" key={other.id} onClick={() => startChat(other)}>
              {other.username}
            </button>
          ))}
        </div>
        {contactsError && (
          <div className="message-action-error" role="alert">
            {contactsError}
            <button
              type="button"
              onClick={() => retryContacts().catch(() => {})}
            >
              Retry
            </button>
          </div>
        )}
        <div className="sidebar-bottom">
          <div className="me-row">
            <Avatar name={user.username} size="sm" />
            <div className="me-details">
              <span className="me-label">Signed in as</span>
              <span className="me-username">{user.username}</span>
            </div>
            <button className="logout-btn" onClick={logout}>
              Sign out
            </button>
            <button type="button" onClick={changePasswordUi}>Change password</button>
            <button type="button" onClick={logoutAllUi}>Log out all</button>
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
        onReply={(message) => {
          window.dispatchEvent(new CustomEvent("wavechat:reply", { detail: message }));
        }}
        onReact={(messageId, emoji) => chatApi.addReaction(messageId, emoji)}
        onMute={toggleMute}
        muted={muted}
        onBlock={blockCurrent}
        onReport={reportCurrent}
      />
      <div className="message-search">
        <input
          value={messageSearch}
          onChange={(event) => setMessageSearch(event.target.value)}
          placeholder="Search messages"
        />
        <button type="button" onClick={runMessageSearch}>Search</button>
        {messageResults.map((message) => (
          <div key={message.id}>{message.body}</div>
        ))}
      </div>
    </div>
  );
}
