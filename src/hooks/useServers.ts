import { useEffect, useState } from "react";
import { collection, documentId, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { requireFirebase } from "../firebase";
import { subscribePresence } from "./usePresence";
import { subscribeServerLinks } from "../services/servers";
import type { Category, Channel, LivePresence, Presence, Server, ServerMember, UserProfile } from "../types/models";

const INITIAL_LOAD_TIMEOUT = 15000;
const PROFILE_BATCH_SIZE = 10;

export function useServers(userId: string | undefined) {
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) {
      setServers([]);
      setLoading(false);
      setError("");
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      if (!active) return;
      setError("O Firestore demorou para carregar suas comunidades. Verifique a conexão e tente novamente.");
      setLoading(false);
    }, INITIAL_LOAD_TIMEOUT);
    const unsubscribe = subscribeServerLinks(
      userId,
      (next) => {
        if (!active) return;
        window.clearTimeout(timer);
        setServers(next);
        setError("");
        setLoading(false);
      },
      (message) => {
        if (!active) return;
        window.clearTimeout(timer);
        setError(message);
        setLoading(false);
      },
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [userId]);

  return { servers, loading, error, setServers };
}

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

export function useServerData(serverId: string | undefined) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [members, setMembers] = useState<ServerMember[]>([]);
  const [loading, setLoading] = useState(Boolean(serverId));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!serverId) {
      setCategories([]);
      setChannels([]);
      setMembers([]);
      setLoading(false);
      setError("");
      return;
    }

    const { db } = requireFirebase();
    setLoading(true);
    setError("");
    let firstCategories = false;
    let firstChannels = false;
    let firstMembers = false;
    let active = true;
    const profileStops = new Map<string, () => void>();
    const presenceStops = new Map<string, () => void>();
    const presenceByUid = new Map<string, LivePresence>();
    const profileByUid = new Map<string, UserProfile>();
    let memberDocs: ServerMember[] = [];

    const timer = window.setTimeout(() => {
      if (!active) return;
      setError("Os dados desta comunidade demoraram para responder. Confira as regras e a conexão com o Firestore.");
      setLoading(false);
    }, INITIAL_LOAD_TIMEOUT);
    const finishIfReady = () => {
      if (active && firstCategories && firstChannels && firstMembers) {
        window.clearTimeout(timer);
        setError("");
        setLoading(false);
      }
    };
    const updateMembers = () => {
      if (!active) return;
      setMembers(memberDocs.map((member) => ({
        ...member,
        profile: profileByUid.get(member.uid),
        presence: presenceByUid.get(member.uid) ?? "offline",
      })));
    };

    const stopCategories = onSnapshot(
      query(collection(db, "servers", serverId, "categories"), orderBy("position", "asc")),
      (snapshot) => {
        if (!active) return;
        setCategories(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Category));
        firstCategories = true;
        finishIfReady();
      },
      (issue) => {
        if (!active) return;
        window.clearTimeout(timer);
        setError(issue.message);
        setLoading(false);
      },
    );
    const stopChannels = onSnapshot(
      query(collection(db, "servers", serverId, "channels"), orderBy("position", "asc")),
      (snapshot) => {
        if (!active) return;
        setChannels(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Channel));
        firstChannels = true;
        finishIfReady();
      },
      (issue) => {
        if (!active) return;
        window.clearTimeout(timer);
        setError(issue.message);
        setLoading(false);
      },
    );
    const stopMembers = onSnapshot(
      query(collection(db, "servers", serverId, "members"), orderBy("joinedAt", "asc")),
      (snapshot) => {
        if (!active) return;
        memberDocs = snapshot.docs.map((item) => item.data() as ServerMember);
        profileStops.forEach((stop) => stop());
        presenceStops.forEach((stop) => stop());
        profileStops.clear();
        presenceStops.clear();
        profileByUid.clear();
        presenceByUid.clear();

        for (const uidBatch of chunks(memberDocs.map((member) => member.uid), PROFILE_BATCH_SIZE)) {
          const batchKey = uidBatch.join("|");
          const profilesQuery = query(collection(db, "users"), where(documentId(), "in", uidBatch));
          profileStops.set(batchKey, onSnapshot(profilesQuery, (profileSnapshot) => {
            if (!active) return;
            for (const userDoc of profileSnapshot.docs) {
              const data = userDoc.data();
              profileByUid.set(userDoc.id, {
                uid: userDoc.id,
                displayName: String(data.displayName || "Pessoa"),
                publicId: typeof data.publicId === "string" ? data.publicId : "",
                avatarDataUrl: typeof data.avatarDataUrl === "string" ? data.avatarDataUrl : null,
                status: (["online", "idle", "dnd", "invisible"].includes(data.status) ? data.status : "online") as Presence,
                customStatus: String(data.customStatus || ""),
              });
            }
            updateMembers();
          }, (issue) => {
            if (active) setError(issue.message);
          }));
        }
        for (const member of memberDocs) {
          presenceStops.set(member.uid, subscribePresence(member.uid, (state) => {
            if (!active) return;
            presenceByUid.set(member.uid, state);
            updateMembers();
          }));
        }
        updateMembers();
        firstMembers = true;
        finishIfReady();
      },
      (issue) => {
        if (!active) return;
        window.clearTimeout(timer);
        setError(issue.message);
        setLoading(false);
      },
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
      stopCategories();
      stopChannels();
      stopMembers();
      profileStops.forEach((stop) => stop());
      presenceStops.forEach((stop) => stop());
    };
  }, [serverId]);

  return { categories, channels, members, loading, error };
}
