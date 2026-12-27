"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Send, Smartphone } from "lucide-react";

type PushState =
  | "checking"
  | "unsupported"
  | "ios-install-needed"
  | "denied"
  | "unsubscribed"
  | "subscribed";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationButton() {
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    async function inspectPush() {
      const ua = navigator.userAgent;
      const isIos =
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);

      if (isIos && !isStandalone) {
        setState("ios-install-needed");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setState("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }

      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const existing = await reg.pushManager.getSubscription();
        setState(existing ? "subscribed" : "unsubscribed");
      } catch {
        setState("unsupported");
      }
    }

    inspectPush();
  }, []);

  async function handleEnable() {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) {
      setStatusMessage("Missing NEXT_PUBLIC_VAPID_PUBLIC_KEY in .env.local");
      return;
    }

    setBusy(true);
    setStatusMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "unsubscribed");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();

      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Could not register device");
      }

      setState("subscribed");
      setStatusMessage("Push enabled on this device");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Failed to enable push"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setStatusMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setState("unsubscribed");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test push failed");
      setStatusMessage("Test push sent");
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Test push failed"
      );
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking" || state === "unsupported") {
    return null;
  }

  if (state === "ios-install-needed") {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowIosTip((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Smartphone className="h-4 w-4 text-slate-500" />
          <span className="hidden sm:inline">Enable iOS Push</span>
        </button>

        {showIosTip && (
          <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-600 shadow-lg">
            <p className="font-semibold text-slate-900">
              Enable Push on iPhone / iPad
            </p>
            <p className="mt-1">
              Tap Safari&apos;s <strong>Share</strong> icon, select{" "}
              <strong>Add to Home Screen</strong>, then open Daymark from your
              Home Screen to turn on push notifications.
            </p>
          </div>
        )}
      </div>
    );
  }

  if (state === "denied") {
    return (
      <span
        title="Notifications are blocked in your browser site settings"
        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700"
      >
        <BellOff className="h-4 w-4" />
        <span className="hidden sm:inline">Push Blocked</span>
      </span>
    );
  }

  return (
    <div className="relative flex items-center gap-1.5">
      {state === "subscribed" ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={handleTestPush}
            title="Send a test push notification"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Test Push</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleDisable}
            title="Push notifications active on this device — click to disable"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
          >
            <BellRing className="h-4 w-4" />
            <span className="hidden sm:inline">Push On</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={handleEnable}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-50"
        >
          <Bell className="h-4 w-4" />
          <span className="hidden sm:inline">
            {busy ? "Enabling..." : "Enable Push"}
          </span>
        </button>
      )}

      {statusMessage && (
        <div className="absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md">
          {statusMessage}
        </div>
      )}
    </div>
  );
}
