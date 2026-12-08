import { useEffect, useRef, useState } from "react";
import { onDisconnect, onValue, ref, serverTimestamp, set } from "firebase/database";
import { realtimeDb, requireFirebase } from "../firebase";
import type { LivePresence, Presence } from "../types/models";

function normalizePresence(value: unknown): LivePresence {
  return value === "online" || value === "idle" || value === "dnd" || value === "invisible" || value === "offline"
    ? value
    : "offline";
}

export function usePresence(uid: string | undefined, status: Presence | undefined): LivePresence {
  const currentStatus = useRef<Presence>(status ?? "online");
  const connected = useRef(false);
  const statusRef = useRef<ReturnType<typeof ref> | null>(null);
  const [livePresence, setLivePresence] = useState<LivePresence>("offline");
  currentStatus.current = status ?? "online";

  useEffect(() => {
    if (!uid || !realtimeDb) {
      setLivePresence("offline");
      return;
    }
    const connectionRef = ref(realtimeDb, ".info/connected");
    const userStatusRef = ref(realtimeDb, `status/${uid}`);
    statusRef.current = userStatusRef;
    const unsubscribe = onValue(connectionRef, async (snapshot) => {
      connected.current = snapshot.val() === true;
      if (!connected.current) {
        setLivePresence("offline");
        return;
      }
      const state = currentStatus.current;
      setLivePresence(state);
      try {
        await onDisconnect(userStatusRef).set({ state: "offline", lastChanged: serverTimestamp() });
        await set(userStatusRef, { state, lastChanged: serverTimestamp() });
      } catch {
        setLivePresence("offline");
      }
    });
    return () => {
      unsubscribe();
      connected.current = false;
      setLivePresence("offline");
      void set(userStatusRef, { state: "offline", lastChanged: serverTimestamp() }).catch(() => undefined);
    };
  }, [uid]);

  useEffect(() => {
    const userStatusRef = statusRef.current;
    if (!connected.current || !userStatusRef || !realtimeDb) return;
    const state = status ?? "online";
    setLivePresence(state);
    void set(userStatusRef, { state, lastChanged: serverTimestamp() }).catch(() => setLivePresence("offline"));
  }, [status]);

  return livePresence;
}

export function subscribePresence(uid: string, next: (state: LivePresence) => void) {
  const { realtimeDb: database } = requireFirebase();
  return onValue(ref(database, `status/${uid}`), (snapshot) => {
    next(normalizePresence(snapshot.val()?.state));
  });
}
