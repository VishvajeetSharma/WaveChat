import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "../../../lib/socketClient.js";
import { extractApiError } from "../../../lib/apiClient.js";
import chatApi from "../api/chat.api.js";
import { mergeConversation, prependOlder, upsertMessage } from "./chatHelpers.js";

const tabIsVisible = () => document.visibilityState === "visible";

function newClientId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function refreshNotificationUi() {
  window.dispatchEvent(new Event("wavechat:notifications-refresh"));
}

/**
 * Insert or update a message. Matches by server id, or by clientId so the
 * optimistic bubble is replaced in place (no duplicate, no remount).
 * Receipt timestamps never go backwards: a late, older copy cannot erase a tick.
 */
export function useChatSocket(currentUserId) {
  const [contacts, setContacts] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messagesByUser, setMessagesByUser] = useState({});
  const [onlineIds, setOnlineIds] = useState(new Set());
  const [typingFrom, setTypingFrom] = useState(null);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(true);
  const [contactsError, setContactsError] = useState("");
  const [hasMoreContacts, setHasMoreContacts] = useState(true);
  const [loadingMoreContacts, setLoadingMoreContacts] = useState(false);
  const [messagesError, setMessagesError] = useState("");

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const messagesRef = useRef(messagesByUser);
  messagesRef.current = messagesByUser;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const hiddenMessageIds = useRef(new Set());
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("wavechat-active-chat");
    const publishActiveChat = () => {
      channel.postMessage({
        type: "active-chat",
        conversationId: activeId,
        pageIsForegrounded:
          document.visibilityState === "visible" && document.hasFocus(),
      });
    };

    publishActiveChat();
    window.addEventListener("focus", publishActiveChat);
    window.addEventListener("blur", publishActiveChat);
    document.addEventListener("visibilitychange", publishActiveChat);
    return () => {
      window.removeEventListener("focus", publishActiveChat);
      window.removeEventListener("blur", publishActiveChat);
      document.removeEventListener("visibilitychange", publishActiveChat);
      channel.close();
    };
  }, [activeId]);

  /* ---------- small state helpers (all stable) ---------- */

  const patchConversation = useCallback((userId, patchFn) => {
    setMessagesByUser((prev) =>
      prev[userId] ? { ...prev, [userId]: prev[userId].map(patchFn) } : prev
    );
  }, []);

  const upsertInConversation = useCallback((userId, message) => {
    setMessagesByUser((prev) => ({
      ...prev,
      [userId]: upsertMessage(prev[userId] || [], message),
    }));
  }, []);

  /** Update the sidebar row (preview, time, ticks) and move it to the top. */
  const applyToContacts = useCallback((otherId, message, { countUnread }) => {
    setContacts((prev) => {
      const idx = prev.findIndex((c) => c.id === otherId);
      if (idx === -1) return prev;
      const updated = {
        ...prev[idx],
        last_message_id: message.id,
        last_message_body: message.body,
        last_message_at: message.created_at,
        last_message_sender_id: message.sender_id,
        last_message_delivered_at: message.delivered_at || null,
        last_message_read_at: message.read_at || null,
      };
      if (countUnread) updated.unread_count = (updated.unread_count || 0) + 1;
      return [updated, ...prev.filter((c) => c.id !== otherId)];
    });
  }, []);

  const clearUnread = useCallback((userId) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === userId && c.unread_count ? { ...c, unread_count: 0 } : c))
    );
  }, []);

  /* ---------- contacts ---------- */

  const loadContacts = useCallback(async ({ append = false } = {}) => {
    try {
      const current = append ? contactsRef.current : [];
      const cursor = current[current.length - 1];
      const users = await chatApi.getContacts({
        before: append ? cursor?.last_message_at : undefined,
        beforeId: append ? cursor?.last_message_id : undefined,
        limit: 50,
      });
      setContacts((prev) => append ? [...prev, ...users] : users);
      setHasMoreContacts(users.length >= 50);
      setContactsError("");
    } catch (error) {
      setContactsError(error.message || "Could not load contacts");
      throw error;
    } finally {
      setLoadingContacts(false);
    }
  }, []);

  useEffect(() => {
    loadContacts().catch(() => {});
  }, [loadContacts]);

  const loadMoreContacts = useCallback(async () => {
    if (loadingMoreContacts || !hasMoreContacts) return;
    setLoadingMoreContacts(true);
    try {
      await loadContacts({ append: true });
    } finally {
      setLoadingMoreContacts(false);
    }
  }, [hasMoreContacts, loadContacts, loadingMoreContacts]);

  const loadConversation = useCallback(
    async (userId, shouldCancel = () => false) => {
      try {
        const fetched = await chatApi.getConversation(userId);
        if (shouldCancel()) return;
        setMessagesByUser((prev) => ({
          ...prev,
          [userId]: mergeConversation(
            prev[userId] || [],
            fetched,
            hiddenMessageIds.current
          ),
        }));
        clearUnread(userId);
        setMessagesError("");
        setHasMoreMessages(fetched.length >= 50);
      } catch (error) {
        setMessagesError(error.message || "Could not load messages");
        throw error;
      }
    },
    [clearUnread]
  );

  const retryContacts = useCallback(() => loadContacts(), [loadContacts]);

  const retryMessages = useCallback(() => {
    const id = activeIdRef.current;
    if (!id) return Promise.resolve();
    return loadConversation(id);
  }, [loadConversation]);

  const loadOlder = useCallback(async () => {
    const userId = activeIdRef.current;
    const current = messagesRef.current[userId] || [];
    if (!userId || loadingOlder || !hasMoreMessages || current.length === 0) return;
    setLoadingOlder(true);
    try {
      const fetched = await chatApi.getConversation(userId, {
        before: current[0].created_at,
        limit: 50,
      });
      setMessagesByUser((prev) => ({
        ...prev,
        [userId]: prependOlder(prev[userId] || [], fetched),
      }));
      setHasMoreMessages(fetched.length >= 50);
    } catch (error) {
      setMessagesError(error.message || "Could not load older messages");
      throw error;
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMoreMessages, loadingOlder]);

  const hideMessageInConversation = useCallback((otherId, messageId, wasUnread = false) => {
    const alreadyHidden = hiddenMessageIds.current.has(messageId);
    hiddenMessageIds.current.add(messageId);
    setMessagesByUser((prev) => ({
      ...prev,
      [otherId]: (prev[otherId] || []).filter((message) => message.id !== messageId),
    }));

    const remaining = (messagesRef.current[otherId] || []).filter(
      (message) => message.id !== messageId
    );
    const latest = remaining[remaining.length - 1];
    setContacts((prev) =>
      prev.map((contact) =>
        contact.id === otherId && contact.last_message_id === messageId
          ? {
              ...contact,
              unread_count:
                wasUnread && !alreadyHidden
                  ? Math.max((contact.unread_count || 0) - 1, 0)
                  : contact.unread_count,
              last_message_id: latest?.id || null,
              last_message_body: latest?.body || null,
              last_message_at: latest?.created_at || null,
              last_message_sender_id: latest?.sender_id || null,
              last_message_delivered_at: latest?.delivered_at || null,
              last_message_read_at: latest?.read_at || null,
            }
          : contact
      )
    );
    if (!alreadyHidden) {
      loadContacts().catch((error) =>
        console.error("Could not refresh contacts after hiding a message:", error)
      );
    }
  }, [loadContacts]);

  /* ---------- history for the open conversation ---------- */

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;

    loadConversation(activeId, () => cancelled).catch((error) =>
      console.error("Could not load conversation:", error)
    );

    // Opening the chat = seen (only if the tab is actually in front of the user).
    if (tabIsVisible()) getSocket()?.emit("message:read", { senderId: activeId });

    return () => {
      cancelled = true;
    };
  }, [activeId, loadConversation]);

  /* ---------- live socket events ---------- */

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleNewMessage = (message) => {
      if (hiddenMessageIds.current.has(message.id)) return;
      const mine = message.sender_id === currentUserId;
      const otherId = mine ? message.receiver_id : message.sender_id;

      upsertInConversation(otherId, message);

      const viewing = activeIdRef.current === otherId && tabIsVisible();
      applyToContacts(otherId, message, { countUnread: !mine && !viewing });
      if (!mine && viewing) clearUnread(otherId);

      // Incoming message while the chat is open and visible -> seen right away.
      if (!mine && viewing) socket.emit("message:read", { senderId: otherId });
      if (!mine && !viewing) {
        window.dispatchEvent(new CustomEvent("wavechat:notification", {
          detail: {
            senderId: otherId,
            title: message.sender_username || "New message",
            body: message.body,
            createdAt: message.created_at,
          },
        }));
      }
    };

    const handleDelivered = ({ by, ids, deliveredAt }) => {
      if (!Array.isArray(ids)) return;
      const hit = new Set(ids);
      patchConversation(by, (m) =>
        hit.has(m.id) && !m.delivered_at ? { ...m, delivered_at: deliveredAt } : m
      );
      setContacts((prev) =>
        prev.map((c) =>
          c.id === by && hit.has(c.last_message_id) && !c.last_message_delivered_at
            ? { ...c, last_message_delivered_at: deliveredAt }
            : c
        )
      );
    };

    const handleRead = ({ by, ids, readAt }) => {
      if (!Array.isArray(ids)) return;
      const hit = new Set(ids);
      patchConversation(by, (m) =>
        hit.has(m.id)
          ? { ...m, read_at: readAt, delivered_at: m.delivered_at || readAt }
          : m
      );
      setContacts((prev) =>
        prev.map((c) =>
          c.id === by && hit.has(c.last_message_id)
            ? {
                ...c,
                last_message_read_at: readAt,
                last_message_delivered_at: c.last_message_delivered_at || readAt,
              }
            : c
        )
      );
    };

    const handlePresence = ({ userId, online }) => {
      setOnlineIds((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId);
        else next.delete(userId);
        return next;
      });
    };

    const handlePresenceSnapshot = ({ userIds }) => {
      if (!Array.isArray(userIds)) return;
      setOnlineIds(new Set(userIds));
    };

    const handleTyping = ({ userId, isTyping }) => {
      if (activeIdRef.current !== userId) return;
      clearTimeout(typingTimeoutRef.current);
      setTypingFrom(isTyping ? userId : null);
      if (isTyping) {
        typingTimeoutRef.current = setTimeout(() => setTypingFrom(null), 1500);
      }
    };

    const handleMessageUpdated = (message) => {
      if (message.hiddenForMe) return;
      const otherId = message.sender_id === currentUserId ? message.receiver_id : message.sender_id;
      upsertInConversation(otherId, message);
      applyToContacts(otherId, message, { countUnread: false });
    };

    const handleMessageDeletedForEveryone = (message) => {
      if (currentUserId === message.receiver_id) refreshNotificationUi();
      const otherId =
        message.sender_id === currentUserId ? message.receiver_id : message.sender_id;
      if (message.hiddenForMe) {
        hideMessageInConversation(otherId, message.id);
        return;
      }
      if (message.wasUnread) {
        setContacts((prev) =>
          prev.map((contact) =>
            contact.id === otherId
              ? { ...contact, unread_count: Math.max((contact.unread_count || 0) - 1, 0) }
              : contact
          )
        );
      }
      patchConversation(otherId, (current) =>
        current.id === message.id ? { ...current, ...message } : current
      );
      applyToContacts(otherId, message, { countUnread: false });
    };

    const handleMessageDeletedForMe = ({
      messageId,
      userId,
      senderId,
      receiverId,
      wasUnread,
    }) => {
      if (userId !== currentUserId || !Number.isInteger(messageId)) return;
      if (receiverId === currentUserId) refreshNotificationUi();
      const otherId = senderId === currentUserId ? receiverId : senderId;
      hideMessageInConversation(otherId, messageId, wasUnread);
    };

    const handleConnect = () => {
      socket.emit("presence:get");
      loadContacts().catch((error) =>
        console.error("Could not reload contacts after reconnecting:", error)
      );
      const id = activeIdRef.current;
      if (id) {
        loadConversation(id).catch((error) =>
          console.error("Could not reload conversation after reconnecting:", error)
        );
        socket.emit("message:read", { senderId: id });
      }
    };

    const handleDisconnect = () => {
      clearTimeout(typingTimeoutRef.current);
      setTypingFrom(null);
    };

    socket.on("message:new", handleNewMessage);
    socket.on("message:delivered", handleDelivered);
    socket.on("message:read", handleRead);
    socket.on("presence:update", handlePresence);
    socket.on("presence:snapshot", handlePresenceSnapshot);
    socket.on("message:typing", handleTyping);
    socket.on("message:updated", handleMessageUpdated);
    socket.on("message:deleted-for-everyone", handleMessageDeletedForEveryone);
    socket.on("message:deleted-for-me", handleMessageDeletedForMe);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    if (socket.connected) handleConnect();

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("message:delivered", handleDelivered);
      socket.off("message:read", handleRead);
      socket.off("presence:update", handlePresence);
      socket.off("presence:snapshot", handlePresenceSnapshot);
      socket.off("message:typing", handleTyping);
      socket.off("message:updated", handleMessageUpdated);
      socket.off("message:deleted-for-everyone", handleMessageDeletedForEveryone);
      socket.off("message:deleted-for-me", handleMessageDeletedForMe);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, [
    currentUserId,
    upsertInConversation,
    applyToContacts,
    patchConversation,
    hideMessageInConversation,
    loadContacts,
    loadConversation,
    clearUnread,
  ]);

  /* ---------- coming back to the tab = seen ---------- */

  useEffect(() => {
    const markActiveSeen = () => {
      const id = activeIdRef.current;
      if (!id || !tabIsVisible()) return;
      getSocket()?.emit("message:read", { senderId: id });
      clearUnread(id);
    };
    document.addEventListener("visibilitychange", markActiveSeen);
    window.addEventListener("focus", markActiveSeen);
    return () => {
      document.removeEventListener("visibilitychange", markActiveSeen);
      window.removeEventListener("focus", markActiveSeen);
    };
  }, [clearUnread]);

  /* ---------- sending ---------- */

  const emitSend = useCallback(
    (draft) =>
      new Promise((resolve, reject) => {
        const receiverId = draft.receiver_id;
      const socket = getSocket();
      if (!socket?.connected) {
        reject(new Error("Not connected"));
        return;
      }
        socket.emit(
          "message:send",
          {
            receiverId,
            body: draft.body,
            clientId: draft.clientId,
            replyToId: draft.replyToId,
          },
          (res) => {
            if (res?.error || !res?.message) {
              console.error("Send failed:", res?.error);
              patchConversation(receiverId, (m) =>
                m.clientId === draft.clientId
                  ? { ...m, pending: false, failed: true }
                  : m
              );
              reject(new Error(res?.error || "Could not send message"));
              return;
            }
            upsertInConversation(receiverId, res.message);
            applyToContacts(receiverId, res.message, { countUnread: false });
            resolve(res.message);
          }
        );
      }),
    [patchConversation, upsertInConversation, applyToContacts]
  );

  const sendMessage = useCallback(
    (body, replyToId) => {
      if (!getSocket()?.connected || !activeId) {
        return Promise.reject(new Error("Not connected"));
      }

      const clientId = newClientId();
      const draft = {
        id: `tmp-${clientId}`,
        clientId,
        sender_id: currentUserId,
        receiver_id: activeId,
        body,
        created_at: new Date().toISOString(),
        delivered_at: null,
        read_at: null,
        pending: true,
        reply_to_id: replyToId || null,
      };

      upsertInConversation(activeId, draft);
      applyToContacts(activeId, draft, { countUnread: false });
      return emitSend({ ...draft, replyToId });
    },
    [activeId, currentUserId, upsertInConversation, applyToContacts, emitSend]
  );

  const retryMessage = useCallback(
    (clientId) => {
      const userId = activeIdRef.current;
      const failed = (messagesRef.current[userId] || []).find(
        (m) => m.clientId === clientId && m.failed
      );
      if (!failed) return;
      patchConversation(userId, (m) =>
        m.clientId === clientId ? { ...m, failed: false, pending: true } : m
      );
      emitSend(failed).catch((error) =>
        console.error("Could not retry message:", error)
      );
    },
    [patchConversation, emitSend]
  );

  const updateMessage = useCallback(
    async (messageId, body) => {
      try {
        const updated = await chatApi.updateMessage(messageId, body);
        const otherId = updated.sender_id === currentUserId ? updated.receiver_id : updated.sender_id;
        upsertInConversation(otherId, updated);
        applyToContacts(otherId, updated, { countUnread: false });
        return updated;
      } catch (error) {
        throw new Error(extractApiError(error, "Could not edit message"));
      }
    },
    [currentUserId, upsertInConversation, applyToContacts]
  );

  const deleteMessageForMe = useCallback(
    async (message) => {
      try {
        await chatApi.deleteMessageForMe(message.id);
        const otherId = message.sender_id === currentUserId ? message.receiver_id : message.sender_id;
        const wasUnread = message.receiver_id === currentUserId && !message.read_at;
        hideMessageInConversation(otherId, message.id, wasUnread);
        if (message.receiver_id === currentUserId && !getSocket()?.connected) {
          refreshNotificationUi();
        }
      } catch (error) {
        throw new Error(extractApiError(error, "Could not delete message for you"));
      }
    },
    [currentUserId, hideMessageInConversation]
  );

  const deleteMessageForEveryone = useCallback(
    async (message) => {
      try {
        const deleted = await chatApi.deleteMessageForEveryone(message.id);
        const otherId = deleted.sender_id === currentUserId ? deleted.receiver_id : deleted.sender_id;
        patchConversation(otherId, (current) =>
          current.id === deleted.id ? { ...current, ...deleted } : current
        );
        applyToContacts(otherId, deleted, { countUnread: false });
        if (deleted.receiver_id === currentUserId && !getSocket()?.connected) {
          refreshNotificationUi();
        }
      } catch (error) {
        throw new Error(extractApiError(error, "Could not delete message for everyone"));
      }
    },
    [currentUserId, patchConversation, applyToContacts]
  );

  const setTyping = useCallback(
    (isTyping) => {
      const socket = getSocket();
      if (!socket || !activeId) return;
      socket.emit("message:typing", { receiverId: activeId, isTyping });
    },
    [activeId]
  );

  return {
    contacts,
    loadingContacts,
    activeId,
    setActiveId,
    messages: messagesByUser[activeId] || [],
    onlineIds,
    isTypingFromActive: typingFrom === activeId,
    sendMessage,
    retryMessage,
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
    updateMessage,
    deleteMessageForMe,
    deleteMessageForEveryone,
    setTyping,
  };
}

export default useChatSocket;
