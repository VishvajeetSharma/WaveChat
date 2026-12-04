const CHANNEL_NAME = "wavechat-active-chat";
let activeConversationId = null;
let pageIsForegrounded = false;

if ("BroadcastChannel" in self) {
  const activeChatChannel = new BroadcastChannel(CHANNEL_NAME);
  activeChatChannel.onmessage = (event) => {
    if (event.data && event.data.type === "active-chat") {
      activeConversationId =
        event.data.conversationId === null ? null : String(event.data.conversationId);
      pageIsForegrounded = event.data.pageIsForegrounded === true;
    }
  };
}

function safeNotificationPayload(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

self.addEventListener("push", (event) => {
  const data = safeNotificationPayload(event.data ? event.data.text() : null);
  const messageId = typeof data.messageId === "string" ? data.messageId : "";
  const conversationId =
    typeof data.conversationId === "string" ? data.conversationId : "";
  const showWhenChatOpen = data.showWhenChatOpen === true;

  if (
    conversationId &&
    activeConversationId === conversationId &&
    pageIsForegrounded &&
    !showWhenChatOpen
  ) {
    event.waitUntil(Promise.resolve());
    return;
  }

  const title =
    typeof data.title === "string" && data.title.trim()
      ? data.title.slice(0, 255)
      : "New message";
  const body =
    typeof data.body === "string" && data.body.trim()
      ? data.body.slice(0, 500)
      : "You have received a new message.";
  const url =
    typeof data.url === "string" && /^\/chat\/[1-9][0-9]*$/.test(data.url)
      ? data.url
      : "/chat";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/logo/wavechat_icon_transparent.png",
      badge: "/logo/wavechat_icon_transparent.png",
      tag: messageId ? `message-${messageId}` : "new-message",
      renotify: true,
      silent: data.soundEnabled === false,
      data: { url, messageId, conversationId },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url =
    event.notification.data &&
    typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/chat";
  const targetUrl = new URL(url, self.location.origin);
  if (targetUrl.origin !== self.location.origin) return;

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clientsList) {
        const clientUrl = new URL(client.url);
        if (clientUrl.origin === self.location.origin) {
          await client.navigate(targetUrl.href);
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(targetUrl.href);
    })()
  );
});
