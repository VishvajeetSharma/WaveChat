import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useChatSocket from "../hooks/useChatSocket.js";
import ContactList from "../components/ContactList.jsx";
import Conversation from "../components/Conversation.jsx";
import Avatar from "../../../shared/components/Avatar.jsx";
import WaveMark from "../../../shared/components/WaveMark.jsx";
import ThemeToggle from "../../../shared/components/ThemeToggle.jsx";
import Footer from "../../../shared/components/Footer.jsx";
import NotificationSettings from "../../notifications/components/NotificationSettings.jsx";

export default function ChatPage() {
  const { user, logout } = useAuth();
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

  const activeContact = contacts.find((c) => c.id === activeId) || null;

  useEffect(() => {
    if (!conversationId) {
      setActiveId(null);
      return;
    }
    const parsed = Number(conversationId);
    if (Number.isInteger(parsed) && parsed > 0) setActiveId(parsed);
  }, [conversationId, setActiveId]);

  const selectChat = (id) => navigate(`/chat/${id}`);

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
      />
    </div>
  );
}
