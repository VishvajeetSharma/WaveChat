import { useCallback, useEffect, useRef, useState } from "react";
import notificationApi from "../api/notification.api.js";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

export function usePushSubscription() {
  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "unsupported"
  );
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const restoringRef = useRef(false);

  const refreshSubscription = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
      setSubscribed(false);
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    setSubscribed(Boolean(subscription));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function restoreGrantedSubscription() {
      if (restoringRef.current) return;
      restoringRef.current = true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
      if (Notification.permission !== "granted") return;

      try {
        const registration = await navigator.serviceWorker.register("/service-worker.js");
        await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (existing && !cancelled) {
          await notificationApi.subscribe(existing.toJSON());
          setSubscribed(true);
        }
      } catch (error) {
        console.error("Could not restore push subscription:", error);
      }
    }

    refreshSubscription().catch(() => setSubscribed(false));
    restoreGrantedSubscription();
    return () => {
      cancelled = true;
    };
  }, [refreshSubscription]);

  const enable = useCallback(async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
      const message = "Desktop notifications are not supported by this browser.";
      setError(message);
      return { ok: false, error: message };
    }
    setBusy(true);
    setError("");
    try {
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        const message = nextPermission === "denied"
          ? "Notifications are blocked in your browser settings."
          : "Notification permission was not granted.";
        setError(message);
        return { ok: false, error: message };
      }

      const publicKey = await notificationApi.getPublicKey();
      if (!publicKey) {
        throw new Error("Desktop notifications are not configured on the server.");
      }
      const registration = await navigator.serviceWorker.register("/service-worker.js");
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      await notificationApi.subscribe(subscription.toJSON());
      setSubscribed(true);
      await notificationApi.updatePreferences({ desktopEnabled: true });
      return { ok: true };
    } catch (error) {
      console.error("Could not enable push notifications:", error);
      const message = error.message || "Could not enable desktop notifications.";
      setError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      await notificationApi.updatePreferences({ desktopEnabled: false });
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await notificationApi.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      return { ok: true };
    } catch (error) {
      console.error("Could not disable push notifications:", error);
      setError(error.message || "Could not disable desktop notifications.");
      return { ok: false };
    } finally {
      setBusy(false);
    }
  }, []);

  return { permission, subscribed, busy, error, enable, disable };
}

export default usePushSubscription;
