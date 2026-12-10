import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from "firebase/firestore";
import { requireFirebase } from "../firebase";

export interface VoiceParticipant {
  uid: string;
  displayName: string;
  sessionId: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  videoEnabled: boolean;
  sharingScreen: boolean;
  joinedAt: number;
  lastSeen?: number;
}

export interface VoicePeerState {
  connectionState: RTCPeerConnectionState;
  iceConnectionState: RTCIceConnectionState;
}

export interface VoiceRoomCallbacks {
  onParticipants: (participants: VoiceParticipant[]) => void;
  onPeerState?: (uid: string, state: VoicePeerState) => void;
  onRemoteStream: (uid: string, stream: MediaStream | null) => void;
  onLocalStream: (stream: MediaStream) => void;
  onScreenShare?: (stream: MediaStream | null) => void;
  onPresenceError?: (error: unknown) => void;
  onError: (message: string) => void;
}

export interface VoiceRoomSession {
  localStream: MediaStream;
  receiveOnly: boolean;
  setMuted: (muted: boolean) => Promise<void>;
  setDeafened: (deafened: boolean) => Promise<void>;
  setSpeaking: (speaking: boolean) => Promise<void>;
  retryConnections: () => Promise<void>;
  setCameraEnabled: (enabled: boolean) => Promise<MediaStream | null>;
  startScreenShare: () => Promise<MediaStream>;
  stopScreenShare: () => Promise<void>;
  setQuality: (quality: "low" | "balanced" | "high") => Promise<void>;
  leave: () => Promise<void>;
}

interface PeerState {
  uid: string;
  sessionId: string;
  sessionRef: DocumentReference;
  pc: RTCPeerConnection;
  videoSender: RTCRtpSender;
  remoteStream: MediaStream;
  offerer: boolean;
  active: boolean;
  sessionCreated: boolean;
  remoteDescriptionSet: boolean;
  settingRemoteDescription: boolean;
  localCandidates: RTCIceCandidateInit[];
  remoteCandidates: RTCIceCandidateInit[];
  seenCandidates: Set<string>;
  stopSession?: Unsubscribe;
  stopCandidates?: Unsubscribe;
}

const MAX_ROOM_SIZE = 5;
function rtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnUrls = (import.meta.env.VITE_RTC_TURN_URLS ?? "").split(",").map((url: string) => url.trim()).filter(Boolean);
  const username = import.meta.env.VITE_RTC_TURN_USERNAME?.trim();
  const credential = import.meta.env.VITE_RTC_TURN_CREDENTIAL?.trim();
  if (turnUrls.length && username && credential) iceServers.push({ urls: turnUrls, username, credential });
  return { iceServers };
}

function rtcDebugEnabled() {
  if (import.meta.env.DEV) return true;
  try { return localStorage.getItem("vorelio-rtc-debug") === "1"; } catch { return false; }
}

function rtcLog(label: string, data: Record<string, unknown>) {
  if (rtcDebugEnabled()) console.debug(`[Vorelio RTC] ${label}`, data);
}

function pairSessionId(
  first: { uid: string; sessionId: string },
  second: { uid: string; sessionId: string },
) {
  const pair = [first, second].sort((a, b) => a.uid.localeCompare(b.uid));
  const encoded = btoa(
    `${pair[0].uid}:${pair[0].sessionId}|${pair[1].uid}:${pair[1].sessionId}`,
  );
  return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function timestampMillis(value: unknown) {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function normalizeVoiceParticipants(value: unknown): VoiceParticipant[] {
  const values = Array.isArray(value) ? value : value && typeof value === "object" ? Object.values(value as Record<string, unknown>) : [];
  return values.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    if (typeof item.uid !== "string" || typeof item.sessionId !== "string") return [];
    return [{
      uid: item.uid,
      displayName: typeof item.displayName === "string" ? item.displayName : "Pessoa da comunidade",
      sessionId: item.sessionId,
      muted: item.muted === true,
      deafened: item.deafened === true,
      speaking: item.speaking === true,
      videoEnabled: item.videoEnabled === true,
      sharingScreen: item.sharingScreen === true,
      joinedAt: timestampMillis(item.joinedAt),
      lastSeen: timestampMillis(item.lastSeen) || timestampMillis(item.joinedAt),
    }];
  });
}

function freshVoiceParticipants(participants: VoiceParticipant[], now = Date.now()) {
  return participants.filter((item) => now - (item.lastSeen ?? item.joinedAt) < 60_000);
}

export function subscribeVoiceRoomParticipants(
  serverId: string,
  channelId: string,
  next: (participants: VoiceParticipant[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const source = query(
    collection(db, "servers", serverId, "channels", channelId, "voiceParticipants"),
    orderBy("joinedAt", "asc"),
  );
  let latest: VoiceParticipant[] = [];
  const emitFresh = () => next(freshVoiceParticipants(latest));
  const stop = onSnapshot(source, (snapshot) => {
    latest = normalizeVoiceParticipants(snapshot.docs.map((item) => ({ uid: item.id, ...item.data({ serverTimestamps: "estimate" }) })));
    emitFresh();
  }, error);
  const cleanupTimer = window.setInterval(emitFresh, 10_000);
  return () => {
    stop();
    window.clearInterval(cleanupTimer);
  };
}

function asIceCandidate(value: unknown): RTCIceCandidateInit | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as RTCIceCandidateInit;
  return typeof candidate.candidate === "string" ? candidate : null;
}

function buildPreview(
  microphone: MediaStream,
  camera: MediaStream | null,
  screen: MediaStream | null,
) {
  return new MediaStream([
    ...microphone.getAudioTracks(),
    ...((screen ?? camera)?.getVideoTracks() ?? []),
  ]);
}

async function clearSession(sessionRef: DocumentReference) {
  try {
    const candidates = await getDocs(collection(sessionRef, "candidates"));
    for (let start = 0; start < candidates.docs.length; start += 450) {
      const batch = writeBatch(sessionRef.firestore);
      candidates.docs
        .slice(start, start + 450)
        .forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }
    await deleteDoc(sessionRef);
  } catch {
    // The other peer may already have removed the ephemeral session.
  }
}

export async function joinVoiceRoom(
  serverId: string,
  channelId: string,
  user: { uid: string; displayName: string },
  callbacks: VoiceRoomCallbacks,
  options: { muteOnJoin?: boolean; receiveOnly?: boolean } = {},
): Promise<VoiceRoomSession> {
  if (
    (!options.receiveOnly && !navigator.mediaDevices?.getUserMedia) ||
    typeof RTCPeerConnection === "undefined"
  ) {
    throw new Error("Este navegador não oferece chamadas de voz.");
  }
  const { db } = requireFirebase();
  const rosterCollection = collection(db, "servers", serverId, "channels", channelId, "voiceParticipants");
  const rosterRef = doc(rosterCollection, user.uid);
  try {
    const currentRoster = await getDocs(query(rosterCollection, orderBy("joinedAt", "asc")));
    const live = freshVoiceParticipants(normalizeVoiceParticipants(currentRoster.docs.map((item) => ({ uid: item.id, ...item.data({ serverTimestamps: "estimate" }) }))));
    if (!currentRoster.docs.some((item) => item.id === user.uid) && live.length >= MAX_ROOM_SIZE) {
      throw new Error(`Esta sala aceita até ${MAX_ROOM_SIZE} pessoas nesta versão.`);
    }
  } catch (issue) {
    if (issue instanceof Error && issue.message.includes("aceita até")) throw issue;
    const code = typeof issue === "object" && issue !== null && "code" in issue ? String(issue.code) : "";
    console.error("[Vorelio] voice roster initial read failed", { code, message: issue instanceof Error ? issue.message : String(issue), serverId, channelId });
    throw new Error("Não foi possível carregar as pessoas da sala. Tente novamente.");
  }

  let microphone: MediaStream;
  if (options.receiveOnly) {
    microphone = new MediaStream();
  } else {
    try {
      microphone = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "PermissionDeniedError") throw new Error("Permita o acesso ao microfone para entrar na sala.");
      if (name === "NotFoundError" || name === "DevicesNotFoundError") throw new Error("Não encontramos um microfone conectado.");
      throw new Error("Não foi possível iniciar o microfone neste navegador.");
    }
  }

  let sessionId = crypto.randomUUID();
  let muted = options.muteOnJoin === true || options.receiveOnly === true;
  if (muted) microphone.getAudioTracks().forEach((track) => (track.enabled = false));
  let deafened = false;
  let speaking = false;
  let camera: MediaStream | null = null;
  let screen: MediaStream | null = null;
  let active = true;
  let participantsStop: Unsubscribe | null = null;
  let heartbeatTimer: number | undefined;
  let staleTimer: number | undefined;
  const peers = new Map<string, PeerState>();
  const creatingPeers = new Set<string>();
  let latestParticipants: VoiceParticipant[] = [];
  let restartingConnections = false;
  let lastRestartAt = 0;
  let restartTimer: number | undefined;
  const currentParticipant: VoiceParticipant = {
    uid: user.uid,
    displayName: user.displayName.slice(0, 32) || "Pessoa da comunidade",
    sessionId,
    muted,
    deafened,
    speaking,
    videoEnabled: false,
    sharingScreen: false,
    joinedAt: Date.now(),
  };

  const updatePresence = async (patch: Partial<VoiceParticipant>) => {
    Object.assign(currentParticipant, patch);
    await updateDoc(rosterRef, { ...patch, lastSeen: serverTimestamp(), updatedAt: serverTimestamp() });
  };

  async function addRemoteCandidate(
    peer: PeerState,
    candidate: RTCIceCandidateInit,
  ) {
    if (!peer.active) return;
    if (!peer.remoteDescriptionSet) {
      peer.remoteCandidates.push(candidate);
      return;
    }
    try {
      await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      rtcLog("remote ICE candidate rejected", { uid: peer.uid, message: error instanceof Error ? error.message : String(error), signalingState: peer.pc.signalingState, iceConnectionState: peer.pc.iceConnectionState });
    }
  }

  async function flushRemoteCandidates(peer: PeerState) {
    const queued = peer.remoteCandidates.splice(0);
    for (const candidate of queued) await addRemoteCandidate(peer, candidate);
  }

  async function sendCandidate(
    peer: PeerState,
    candidate: RTCIceCandidateInit,
  ) {
    if (!active || !peer.active) return;
    if (!peer.sessionCreated) {
      peer.localCandidates.push(candidate);
      return;
    }
    try {
      await addDoc(collection(peer.sessionRef, "candidates"), {
        fromUid: user.uid,
        candidate,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      if (active)
        callbacks.onError(
          "A conexão de voz foi interrompida. Tente novamente.",
        );
      console.warn("Vorelio RTC candidate rejected", error);
    }
  }

  async function flushLocalCandidates(peer: PeerState) {
    const queued = peer.localCandidates.splice(0);
    for (const candidate of queued) await sendCandidate(peer, candidate);
  }

  function watchCandidates(peer: PeerState) {
    if (peer.stopCandidates) return;
    const candidateQuery = query(
      collection(peer.sessionRef, "candidates"),
      where("fromUid", "==", peer.uid),
    );
    peer.stopCandidates = onSnapshot(
      candidateQuery,
      (snapshot) => {
        for (const item of snapshot.docs) {
          if (peer.seenCandidates.has(item.id)) continue;
          peer.seenCandidates.add(item.id);
          const candidate = asIceCandidate(item.data().candidate);
          if (candidate) void addRemoteCandidate(peer, candidate);
        }
      },
      (error) => {
        if (active)
          callbacks.onError("Não foi possível receber a sinalização de voz.");
        console.warn("Vorelio RTC candidate listener failed", error);
      },
    );
  }

  async function answerOffer(
    peer: PeerState,
    offer: RTCSessionDescriptionInit,
  ) {
    if (peer.remoteDescriptionSet || peer.settingRemoteDescription || !peer.active) return;
    peer.settingRemoteDescription = true;
    peer.sessionCreated = true;
    watchCandidates(peer);
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(offer));
      peer.remoteDescriptionSet = true;
      peer.settingRemoteDescription = false;
      await flushRemoteCandidates(peer);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      await updateDoc(peer.sessionRef, {
        answer: { type: answer.type, sdp: answer.sdp },
        updatedAt: serverTimestamp(),
      });
      await flushLocalCandidates(peer);
    } catch (error) {
      peer.settingRemoteDescription = false;
      peer.remoteDescriptionSet = false;
      if (active)
        callbacks.onError(
          "A conexão de voz não conseguiu negociar com a outra pessoa.",
        );
      console.warn("Vorelio RTC answer failed", error);
    }
  }

  function listenToOffer(peer: PeerState) {
    peer.stopSession = onSnapshot(
      peer.sessionRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        if (
          data.offer &&
          typeof data.offer.sdp === "string" &&
          data.offer.type === "offer"
        ) {
          void answerOffer(peer, data.offer as RTCSessionDescriptionInit);
        }
      },
      (error) => {
        if (active)
          callbacks.onError(
            "Não foi possível iniciar a chamada. Tente novamente.",
          );
        console.warn("Vorelio RTC offer listener failed", error);
      },
    );
  }

  function scheduleConnectionRetry() {
    if (!active || restartTimer !== undefined) return;
    restartTimer = window.setTimeout(() => {
      restartTimer = undefined;
      if ([...peers.values()].some((peer) => peer.pc.connectionState === "failed" || peer.pc.connectionState === "disconnected" || peer.pc.iceConnectionState === "failed")) {
        void retryConnections().catch((error) => {
          rtcLog("automatic ICE restart failed", { message: error instanceof Error ? error.message : String(error) });
          if (active) callbacks.onError("A conexão caiu. Tente reconectar à sala.");
        });
      }
    }, 3500);
  }

  function listenToAnswer(peer: PeerState) {
    peer.stopSession = onSnapshot(
      peer.sessionRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const answer = snapshot.data().answer;
        if (
          !answer ||
          typeof answer.sdp !== "string" ||
          peer.remoteDescriptionSet ||
          peer.settingRemoteDescription
        )
          return;
        peer.settingRemoteDescription = true;
        void peer.pc
          .setRemoteDescription(
            new RTCSessionDescription(answer as RTCSessionDescriptionInit),
          )
          .then(async () => {
            peer.remoteDescriptionSet = true;
            peer.settingRemoteDescription = false;
            await flushRemoteCandidates(peer);
          })
          .catch((error) => {
            peer.settingRemoteDescription = false;
            peer.remoteDescriptionSet = false;
            if (active)
              callbacks.onError(
                "A conexão de voz não aceitou a resposta remota.",
              );
            console.warn("Vorelio RTC answer rejected", error);
          });
      },
      (error) => {
        if (active)
          callbacks.onError("A sala não pôde receber a resposta de voz.");
        console.warn("Vorelio RTC answer listener failed", error);
      },
    );
  }

  async function createPeer(remote: VoiceParticipant) {
    if (
      !active ||
      remote.uid === user.uid ||
      peers.has(remote.uid) ||
      creatingPeers.has(remote.uid)
    )
      return;
    creatingPeers.add(remote.uid);
    const offerer = user.uid.localeCompare(remote.uid) < 0;
    const sessionKey = pairSessionId(
      { uid: user.uid, sessionId },
      { uid: remote.uid, sessionId: remote.sessionId },
    );
    const sessionRef = doc(
      db,
      "servers",
      serverId,
      "channels",
      channelId,
      "rtcSessions",
      sessionKey,
    );
    const configuration = rtcConfiguration();
    rtcLog("peer created", { remoteUid: remote.uid, iceServers: configuration.iceServers?.map((server) => server.urls), turnConfigured: Boolean(configuration.iceServers?.some((server) => (Array.isArray(server.urls) ? server.urls : [server.urls]).some((url) => String(url).startsWith("turn")))) });
    const pc = new RTCPeerConnection(configuration);
    // Reserve the video m-line before the initial offer; camera/screen replaceTrack stays negotiated.
    const videoSender = pc.addTransceiver("video", {
      direction: "sendrecv",
    }).sender;
    const microphoneTracks = microphone.getAudioTracks();
    if (microphoneTracks.length) {
      for (const track of microphoneTracks) pc.addTrack(track, microphone);
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    const initialVideo =
      screen?.getVideoTracks()[0] ?? camera?.getVideoTracks()[0] ?? null;
    if (initialVideo) {
      try {
        await videoSender.replaceTrack(initialVideo);
      } catch (error) {
        creatingPeers.delete(remote.uid);
        pc.close();
        if (active)
          callbacks.onError("Não foi possível iniciar o vídeo desta sala.");
        return;
      }
    }
    const peer: PeerState = {
      uid: remote.uid,
      sessionId: remote.sessionId,
      sessionRef,
      pc,
      videoSender,
      remoteStream: new MediaStream(),
      offerer,
      active: true,
      sessionCreated: false,
      remoteDescriptionSet: false,
      settingRemoteDescription: false,
      localCandidates: [],
      remoteCandidates: [],
      seenCandidates: new Set(),
    };
    peers.set(remote.uid, peer);
    pc.ontrack = (event) => {
      const tracks = event.streams[0]?.getTracks() ?? [event.track];
      for (const track of tracks) {
        if (!peer.remoteStream.getTracks().some((currentTrack) => currentTrack.id === track.id)) {
          peer.remoteStream.addTrack(track);
        }
        track.onended = () => {
          peer.remoteStream.removeTrack(track);
          const liveTracksRemain = peer.remoteStream.getTracks().some((item) => item.readyState === "live");
          callbacks.onRemoteStream(remote.uid, liveTracksRemain ? peer.remoteStream : null);
        };
      }
      rtcLog("remote track received", {
        uid: remote.uid,
        streamCount: event.streams.length,
        tracks: peer.remoteStream.getTracks().map((track) => ({ kind: track.kind, readyState: track.readyState, muted: track.muted })),
      });
      callbacks.onRemoteStream(remote.uid, peer.remoteStream);
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) void sendCandidate(peer, event.candidate.toJSON());
    };
    const logPeerState = () => {
      callbacks.onPeerState?.(remote.uid, { connectionState: pc.connectionState, iceConnectionState: pc.iceConnectionState });
      rtcLog("peer state", {
        uid: remote.uid,
        connectionState: pc.connectionState,
        iceConnectionState: pc.iceConnectionState,
        iceGatheringState: pc.iceGatheringState,
        signalingState: pc.signalingState,
        localTracks: pc.getSenders().flatMap((sender) => sender.track ? [{ kind: sender.track.kind, readyState: sender.track.readyState }] : []),
        remoteTracks: peer.remoteStream.getTracks().map((track) => ({ kind: track.kind, readyState: track.readyState, muted: track.muted })),
      });
      if (["failed", "disconnected"].includes(pc.connectionState) || ["failed", "disconnected"].includes(pc.iceConnectionState)) scheduleConnectionRetry();
    };
    pc.onconnectionstatechange = logPeerState;
    pc.oniceconnectionstatechange = logPeerState;

    if (offerer) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await setDoc(sessionRef, {
          participants: [user.uid, remote.uid],
          offerer: user.uid,
          offer: { type: offer.type, sdp: offer.sdp },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        peer.sessionCreated = true;
        watchCandidates(peer);
        listenToAnswer(peer);
        await flushLocalCandidates(peer);
      } catch (error) {
        if (active)
          callbacks.onError(
            "Não foi possível iniciar a chamada. Tente novamente.",
          );
        console.warn("Vorelio RTC offer failed", error);
        await disposePeer(remote.uid, false);
      }
    } else {
      listenToOffer(peer);
    }
    creatingPeers.delete(remote.uid);
  }

  async function disposePeer(uid: string, removeSession: boolean) {
    const peer = peers.get(uid);
    if (!peer) return;
    peers.delete(uid);
    peer.active = false;
    peer.stopSession?.();
    peer.stopCandidates?.();
    peer.pc.ontrack = null;
    peer.pc.onicecandidate = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.oniceconnectionstatechange = null;
    peer.pc.close();
    callbacks.onRemoteStream(uid, null);
    if (removeSession && peer.sessionCreated)
      void clearSession(peer.sessionRef);
  }

  async function retryConnections() {
    if (!active || restartingConnections || Date.now() - lastRestartAt < 4500) return;
    restartingConnections = true;
    lastRestartAt = Date.now();
    try {
      sessionId = crypto.randomUUID();
      await updatePresence({ sessionId });
      const remoteParticipants = latestParticipants.filter((item) => item.uid !== user.uid);
      for (const uid of [...peers.keys()]) await disposePeer(uid, true);
      for (const remote of remoteParticipants) await createPeer(remote);
      rtcLog("ICE session restarted", { sessionId, peers: remoteParticipants.length });
    } finally {
      restartingConnections = false;
    }
  }

  function publishParticipants(raw: VoiceParticipant[]) {
    if (!active) return;
    const participants = freshVoiceParticipants(raw);
    latestParticipants = participants;
    rtcLog("presence snapshot", { room: `${serverId}/${channelId}`, count: participants.length, uids: participants.map((item) => item.uid) });
    callbacks.onParticipants(participants);
    const currentPeers = new Map(participants.map((item) => [item.uid, item]));
    for (const [uid, peer] of peers) {
      const currentRemote = currentPeers.get(uid);
      if (!currentRemote || currentRemote.sessionId !== peer.sessionId) void disposePeer(uid, true);
    }
    for (const remote of participants) {
      if (remote.uid !== user.uid && !peers.has(remote.uid)) void createPeer(remote);
    }
  }

  try {
    await setDoc(rosterRef, {
      ...currentParticipant,
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    microphone.getTracks().forEach((track) => track.stop());
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "unknown";
    console.error("[Vorelio] Firestore voice roster write failed", { code, message: error instanceof Error ? error.message : String(error), serverId, channelId, uid: user.uid });
    throw new Error("Não foi possível entrar na sala. Confira sua conexão e tente novamente.");
  }
  callbacks.onLocalStream(buildPreview(microphone, camera, screen));
  const rosterQuery = query(rosterCollection, orderBy("joinedAt", "asc"));
  participantsStop = onSnapshot(
    rosterQuery,
    (snapshot) => publishParticipants(normalizeVoiceParticipants(snapshot.docs.map((item) => ({ uid: item.id, ...item.data({ serverTimestamps: "estimate" }) })))),
    (error) => {
      if (active) {
        if (callbacks.onPresenceError) callbacks.onPresenceError(error);
        else callbacks.onError("Não foi possível acompanhar as pessoas na sala de voz.");
      }
      console.error("[Vorelio] Firestore voice roster listener failed", { code: "code" in error ? String((error as Error & { code?: unknown }).code ?? "unknown") : "unknown", message: error.message, serverId, channelId });
    },
  );
  heartbeatTimer = window.setInterval(() => {
    if (!active) return;
    void updateDoc(rosterRef, { lastSeen: serverTimestamp(), updatedAt: serverTimestamp() }).catch((error: unknown) => {
      if (active) callbacks.onPresenceError?.(error);
      rtcLog("voice roster heartbeat failed", { message: error instanceof Error ? error.message : String(error), serverId, channelId });
    });
  }, 20_000);
  staleTimer = window.setInterval(() => publishParticipants(latestParticipants), 10_000);

  async function stopScreenShare() {
    if (!active || !screen) return;
    const previous = screen;
    screen = null;
    callbacks.onScreenShare?.(null);
    previous.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    const cameraTrack = camera?.getVideoTracks()[0] ?? null;
    const replacements = await Promise.allSettled(
      [...peers.values()].map((peer) => peer.videoSender.replaceTrack(cameraTrack)),
    );
    replacements.forEach((result) => {
      if (result.status === "rejected") {
        rtcLog("screen share track restore failed", { message: result.reason instanceof Error ? result.reason.message : String(result.reason) });
      }
    });
    // Always release the room's share marker, even if a peer connection has already closed.
    await updatePresence({ sharingScreen: false });
    callbacks.onLocalStream(buildPreview(microphone, camera, screen));
  }

  return {
    localStream: buildPreview(microphone, camera, screen),
    receiveOnly: options.receiveOnly === true,
    async setMuted(nextMuted: boolean) {
      muted = nextMuted;
      microphone.getAudioTracks().forEach((track) => (track.enabled = !muted));
      await updatePresence({ muted, ...(muted ? { speaking: false } : {}) });
    },
    async setDeafened(nextDeafened: boolean) {
      deafened = nextDeafened;
      await updatePresence({ deafened });
    },
    async setSpeaking(nextSpeaking: boolean) {
      if (speaking === nextSpeaking) return;
      speaking = nextSpeaking;
      await updatePresence({ speaking });
    },
    retryConnections,
    async setCameraEnabled(enabled: boolean) {
      if (enabled && !camera) {
        camera = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, frameRate: { ideal: 30 } },
          audio: false,
        });
      }
      if (!enabled && camera) {
        camera.getTracks().forEach((track) => track.stop());
        camera = null;
      }
      const videoTrack =
        screen?.getVideoTracks()[0] ?? camera?.getVideoTracks()[0] ?? null;
      await Promise.all(
        [...peers.values()].map((peer) =>
          peer.videoSender.replaceTrack(videoTrack),
        ),
      );
      await updatePresence({ videoEnabled: enabled });
      const nextStream = buildPreview(microphone, camera, screen);
      callbacks.onLocalStream(nextStream);
      return nextStream;
    },
    async startScreenShare() {
      if (!navigator.mediaDevices?.getDisplayMedia)
        throw new Error("Este navegador não oferece compartilhamento de tela.");
      if (screen) return screen;
      const otherSharer = latestParticipants.find((participant) => participant.uid !== user.uid && participant.sharingScreen);
      if (otherSharer) throw new Error(`${otherSharer.displayName} ainda está compartilhando a tela. Aguarde o fim para transmitir.`);
      screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      });
      const screenTrack = screen.getVideoTracks()[0];
      if (!screenTrack)
        throw new Error("A captura de tela não retornou vídeo.");
      screenTrack.onended = () => void stopScreenShare();
      try {
        await Promise.all([...peers.values()].map((peer) => peer.videoSender.replaceTrack(screenTrack)));
        await updatePresence({ sharingScreen: true });
        callbacks.onScreenShare?.(screen);
        callbacks.onLocalStream(buildPreview(microphone, camera, screen));
        return screen;
      } catch (error) {
        const failed = screen;
        screen = null;
        failed?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
        callbacks.onScreenShare?.(null);
        await Promise.all([...peers.values()].map((peer) => peer.videoSender.replaceTrack(camera?.getVideoTracks()[0] ?? null).catch(() => undefined)));
        throw error;
      }
    },
    stopScreenShare,
    async setQuality(quality: "low" | "balanced" | "high") {
      const bitrates = { low: 700_000, balanced: 1_600_000, high: 2_800_000 };
      await Promise.all(
        [...peers.values()].map(async (peer) => {
          const parameters = peer.videoSender.getParameters();
          if (!parameters.encodings?.length) parameters.encodings = [{}];
          parameters.encodings[0].maxBitrate = bitrates[quality];
          await peer.videoSender.setParameters(parameters);
        }),
      );
    },
    async leave() {
      if (!active) return;
      active = false;
      if (restartTimer !== undefined) window.clearTimeout(restartTimer);
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      if (staleTimer !== undefined) window.clearInterval(staleTimer);
      participantsStop?.();
      await deleteDoc(rosterRef).catch(() => undefined);
      await Promise.all([...peers.keys()].map((uid) => disposePeer(uid, true)));
      microphone.getTracks().forEach((track) => track.stop());
      camera?.getTracks().forEach((track) => track.stop());
      if (screen) {
        screen.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
        screen = null;
      }
      callbacks.onLocalStream(new MediaStream());
    },
  };
}
