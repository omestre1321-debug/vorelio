import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from "firebase/firestore";
import {
  child,
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
  type DataSnapshot,
  type DatabaseReference,
} from "firebase/database";
import { requireFirebase } from "../firebase";

export interface VoiceParticipant {
  uid: string;
  displayName: string;
  sessionId: string;
  muted: boolean;
  videoEnabled: boolean;
  sharingScreen: boolean;
  joinedAt: number;
}

export interface VoiceRoomCallbacks {
  onParticipants: (participants: VoiceParticipant[]) => void;
  onRemoteStream: (uid: string, stream: MediaStream | null) => void;
  onLocalStream: (stream: MediaStream) => void;
  onScreenShare?: (stream: MediaStream | null) => void;
  onError: (message: string) => void;
}

export interface VoiceRoomSession {
  localStream: MediaStream;
  setMuted: (muted: boolean) => Promise<void>;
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
  localCandidates: RTCIceCandidateInit[];
  remoteCandidates: RTCIceCandidateInit[];
  seenCandidates: Set<string>;
  stopSession?: Unsubscribe;
  stopCandidates?: Unsubscribe;
}

const MAX_ROOM_SIZE = 5;
const STUN_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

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
): Promise<VoiceRoomSession> {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    typeof RTCPeerConnection === "undefined"
  ) {
    throw new Error("Este navegador não oferece recursos de voz WebRTC.");
  }
  const { db, realtimeDb } = requireFirebase();
  const participantsRef = ref(
    realtimeDb,
    `voiceRooms/${serverId}/${channelId}/participants`,
  );
  const participantRef = child(participantsRef, user.uid);
  let current: DataSnapshot;
  let room: DataSnapshot;
  try {
    current = await get(participantRef);
    room = await get(participantsRef);
  } catch {
    throw new Error(
      "Atualize as regras do Realtime Database antes de entrar na sala.",
    );
  }
  if (
    !current.exists() &&
    Object.keys(room.val() ?? {}).length >= MAX_ROOM_SIZE
  ) {
    throw new Error(
      `Esta sala aceita até ${MAX_ROOM_SIZE} pessoas nesta versão.`,
    );
  }

  let microphone: MediaStream;
  try {
    microphone = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      throw new Error("Permita o acesso ao microfone para entrar na sala.");
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      throw new Error("Não encontramos um microfone conectado.");
    }
    throw new Error("Não foi possível iniciar o microfone neste navegador.");
  }

  const sessionId = crypto.randomUUID();
  let muted = false;
  let camera: MediaStream | null = null;
  let screen: MediaStream | null = null;
  let active = true;
  let participantsStop: (() => void) | null = null;
  let disconnect: ReturnType<typeof onDisconnect> | null = null;
  const peers = new Map<string, PeerState>();
  const creatingPeers = new Set<string>();
  const localRef: DatabaseReference = participantRef;
  const currentParticipant: VoiceParticipant = {
    uid: user.uid,
    displayName: user.displayName.slice(0, 32) || "Pessoa da comunidade",
    sessionId,
    muted,
    videoEnabled: false,
    sharingScreen: false,
    joinedAt: Date.now(),
  };

  const updatePresence = async (patch: Partial<VoiceParticipant>) => {
    Object.assign(currentParticipant, patch);
    await update(localRef, { ...patch, updatedAt: Date.now() });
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
    } catch {
      // Candidates may be obsolete after a transient peer reconnect.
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
          "A sinalização de voz foi bloqueada pelas regras do Firestore.",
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
    if (peer.remoteDescriptionSet || !peer.active) return;
    peer.remoteDescriptionSet = true;
    peer.sessionCreated = true;
    watchCandidates(peer);
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushRemoteCandidates(peer);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      await updateDoc(peer.sessionRef, {
        answer: { type: answer.type, sdp: answer.sdp },
        updatedAt: serverTimestamp(),
      });
      await flushLocalCandidates(peer);
    } catch (error) {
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
            "A sala não pôde abrir a negociação de voz no Firestore.",
          );
        console.warn("Vorelio RTC offer listener failed", error);
      },
    );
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
          peer.remoteDescriptionSet
        )
          return;
        peer.remoteDescriptionSet = true;
        void peer.pc
          .setRemoteDescription(
            new RTCSessionDescription(answer as RTCSessionDescriptionInit),
          )
          .then(() => flushRemoteCandidates(peer))
          .catch((error) => {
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
    const pc = new RTCPeerConnection(STUN_SERVERS);
    const videoSender = pc.addTransceiver("video", {
      direction: "sendrecv",
    }).sender;
    for (const track of microphone.getAudioTracks())
      pc.addTrack(track, microphone);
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
      localCandidates: [],
      remoteCandidates: [],
      seenCandidates: new Set(),
    };
    peers.set(remote.uid, peer);
    pc.ontrack = (event) => {
      const track = event.track;
      if (
        !peer.remoteStream
          .getTracks()
          .some((currentTrack) => currentTrack.id === track.id)
      ) {
        peer.remoteStream.addTrack(track);
      }
      callbacks.onRemoteStream(remote.uid, peer.remoteStream);
      track.onended = () =>
        callbacks.onRemoteStream(remote.uid, peer.remoteStream);
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) void sendCandidate(peer, event.candidate.toJSON());
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" && active) {
        callbacks.onError(
          "A conexão direta falhou. Algumas redes exigem um servidor TURN.",
        );
      }
    };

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
            "Não foi possível iniciar a sinalização de voz. Verifique as Rules do Firestore.",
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
    peer.pc.close();
    callbacks.onRemoteStream(uid, null);
    if (removeSession && peer.sessionCreated)
      void clearSession(peer.sessionRef);
  }

  try {
    const presence = await onDisconnect(participantRef);
    await presence.remove();
    disconnect = presence;
    await set(participantRef, currentParticipant);
  } catch (error) {
    microphone.getTracks().forEach((track) => track.stop());
    await disconnect?.cancel().catch(() => undefined);
    throw new Error(
      "As regras do Realtime Database ainda não permitem presença de voz. Publique database.rules.json.",
    );
  }
  callbacks.onLocalStream(buildPreview(microphone, camera, screen));
  participantsStop = onValue(
    participantsRef,
    (snapshot) => {
      if (!active) return;
      const value = snapshot.val() as Record<string, VoiceParticipant> | null;
      const participants = Object.values(value ?? {}).filter(
        (item) =>
          item &&
          typeof item.uid === "string" &&
          typeof item.sessionId === "string",
      );
      callbacks.onParticipants(participants);
      const currentPeers = new Map(
        participants.map((item) => [item.uid, item]),
      );
      for (const [uid, peer] of peers) {
        const currentRemote = currentPeers.get(uid);
        if (!currentRemote || currentRemote.sessionId !== peer.sessionId) {
          void disposePeer(uid, true);
        }
      }
      for (const remote of participants) {
        if (remote.uid !== user.uid && !peers.has(remote.uid))
          void createPeer(remote);
      }
    },
    (error) => {
      if (active)
        callbacks.onError(
          "Não foi possível acompanhar as pessoas na sala de voz.",
        );
      console.warn("Vorelio voice presence listener failed", error);
    },
  );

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
    await Promise.all(
      [...peers.values()].map((peer) =>
        peer.videoSender.replaceTrack(cameraTrack),
      ),
    );
    await updatePresence({ sharingScreen: false });
    callbacks.onLocalStream(buildPreview(microphone, camera, screen));
  }

  return {
    localStream: buildPreview(microphone, camera, screen),
    async setMuted(nextMuted: boolean) {
      muted = nextMuted;
      microphone.getAudioTracks().forEach((track) => (track.enabled = !muted));
      await updatePresence({ muted });
    },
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
      screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      });
      const screenTrack = screen.getVideoTracks()[0];
      if (!screenTrack)
        throw new Error("A captura de tela não retornou vídeo.");
      screenTrack.onended = () => void stopScreenShare();
      await Promise.all(
        [...peers.values()].map((peer) =>
          peer.videoSender.replaceTrack(screenTrack),
        ),
      );
      await updatePresence({ sharingScreen: true });
      callbacks.onScreenShare?.(screen);
      callbacks.onLocalStream(buildPreview(microphone, camera, screen));
      return screen;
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
      participantsStop?.();
      await disconnect?.cancel().catch(() => undefined);
      await remove(participantRef).catch(() => undefined);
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
      callbacks.onParticipants([]);
    },
  };
}
