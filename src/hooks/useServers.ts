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
      setError("Suas comunidades estão demorando para carregar. Verifique sua conexão e tente novamente.");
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
      () => {
        if (!active) return;
        window.clearTimeout(timer);
        setError("Não foi possível carregar suas comunidades. Verifique sua conexão e tente novamente.");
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
  const [dataServerId, setDataServerId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(serverId));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!serverId) {
      setCategories([]);
      setChannels([]);
      setMembers([]);
      setDataServerId(undefined);
      setLoading(false);
      setError("");
      return;
    }

    const { db } = requireFirebase();
    setLoading(true);
    setDataServerId(undefined);
    setCategories([]);
    setChannels([]);
    setMembers([]);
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
      setError("Esta comunidade está demorando para carregar. Verifique sua conexão e tente novamente.");
      setLoading(false);
    }, INITIAL_LOAD_TIMEOUT);
    const finishIfReady = () => {
      if (active && firstCategories && firstChannels && firstMembers) {
        window.clearTimeout(timer);
        setError("");
        setDataServerId(serverId);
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
      () => {
        if (!active) return;
        window.clearTimeout(timer);
        setError("Não foi possível carregar as categorias. Verifique sua conexão e tente novamente.");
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
      () => {
        if (!active) return;
        window.clearTimeout(timer);
        setError("Não foi possível carregar os canais. Verifique sua conexão e tente novamente.");
        setLoading(false);
      },
    );
    const stopMembers = onSnapshot(
      query(collection(db, "servers", serverId, "members"), orderBy("joinedAt", "asc")),
      (snapshot) => {
        if (!active) return;
        memberDocs = snapshot.docs.map((item) => item.data() as ServerMember);
        const memberUids = memberDocs.map((member) => member.uid);
        const desiredBatches = chunks(memberUids, PROFILE_BATCH_SIZE);
        const desiredBatchKeys = new Set(desiredBatches.map((batch) => batch.join("|")));
        const desiredMemberUids = new Set(memberUids);

        for (const [key, stop] of profileStops) {
          if (!desiredBatchKeys.has(key)) {
            stop();
            profileStops.delete(key);
          }
        }
        for (const [uid, stop] of presenceStops) {
          if (!desiredMemberUids.has(uid)) {
            stop();
            presenceStops.delete(uid);
            presenceByUid.delete(uid);
          }
        }

        for (const uidBatch of desiredBatches) {
          const batchKey = uidBatch.join("|");
          if (profileStops.has(batchKey)) continue;
          const profilesQuery = query(collection(db, "users"), where(documentId(), "in", uidBatch));
          profileStops.set(batchKey, onSnapshot(profilesQuery, (profileSnapshot) => {
            if (!active) return;
            const found = new Set(profileSnapshot.docs.map((userDoc) => userDoc.id));
            for (const uid of uidBatch) if (!found.has(uid)) profileByUid.delete(uid);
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
          }, () => {
            if (active) setError("Não foi possível carregar os perfis desta comunidade.");
          }));
        }
        for (const member of memberDocs) {
          if (presenceStops.has(member.uid)) continue;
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
      () => {
        if (!active) return;
        window.clearTimeout(timer);
        setError("Não foi possível carregar os membros. Verifique sua conexão e tente novamente.");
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

  return { categories, channels, members, loading, error, dataServerId };
}
