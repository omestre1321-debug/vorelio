import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Camera,
  CameraOff,
  Check,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Radio,
  ScreenShare,
  ShieldCheck,
  Signal,
  AlertCircle,
  LoaderCircle,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Select } from "./ui/Select";
import {
  joinVoiceRoom,
  subscribeVoiceRoomParticipants,
  type VoicePeerState,
  type VoiceParticipant,
  type VoiceRoomSession,
} from "../services/voice";
import type { Channel, LivePresence, ServerMember, UserProfile } from "../types/models";
import { friendlyUiError } from "../copy";

function RemoteMedia({
  stream,
  muted,
  volume,
}: {
  stream: MediaStream;
  muted: boolean;
  volume: number;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (audioRef.current) audioRef.current.srcObject = stream;
  }, [stream]);
  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = muted ? 0 : volume;
    audioRef.current.muted = muted;
    if (!muted) void audioRef.current.play().catch(() => undefined);
  }, [muted, volume, stream]);
  return <audio ref={audioRef} autoPlay playsInline muted={muted} />;
}

function ParticipantVideo({ stream, name }: { stream: MediaStream; name: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setReady(false);
    const markReady = () => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
        setReady(true);
      }
    };
    video.addEventListener("loadeddata", markReady);
    video.addEventListener("playing", markReady);
    video.srcObject = stream;
    void video.play().then(markReady).catch(() => undefined);
    return () => {
      video.removeEventListener("loadeddata", markReady);
      video.removeEventListener("playing", markReady);
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={videoRef}
      className="voice-participant__video"
      autoPlay
      playsInline
      muted
      aria-label={`Vídeo de ${name}`}
      style={{ opacity: ready ? 1 : 0 }}
    />
  );
}

function useActiveSpeakers(
  streams: Record<string, MediaStream>,
  audioContext: AudioContext | null,
) {
  const [active, setActive] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!audioContext) return;
    const analysers = new Map<string, AnalyserNode>();
    const sources: AudioNode[] = [];
    const silentGains: GainNode[] = [];
    for (const [uid, stream] of Object.entries(streams)) {
      const audioTracks = stream
        .getAudioTracks()
        .filter((track) => track.readyState === "live");
      if (!audioTracks.length) continue;
      try {
        const source = audioContext.createMediaStreamSource(
          new MediaStream(audioTracks),
        );
        const analyser = audioContext.createAnalyser();
        const silentGain = audioContext.createGain();
        analyser.fftSize = 256;
        silentGain.gain.value = 0;
        source.connect(analyser);
        analyser.connect(silentGain);
        silentGain.connect(audioContext.destination);
        analysers.set(uid, analyser);
        sources.push(source);
        silentGains.push(silentGain);
      } catch {
        // Audio visualization is decorative; receiving the call remains functional.
      }
    }
    let frame = 0;
    let running = true;
    const samples = new Uint8Array(256);
    const lastActiveAt = new Map<string, number>();
    const releaseDelayMs = 550;
    const detect = () => {
      if (!running) return;
      const activeNow = new Set<string>();
      const now = performance.now();
      for (const [uid, analyser] of analysers) {
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) {
          const value = (sample - 128) / 128;
          energy += value * value;
        }
        if (Math.sqrt(energy / samples.length) > 0.035) lastActiveAt.set(uid, now);
        const lastActive = lastActiveAt.get(uid);
        if (lastActive !== undefined && now - lastActive < releaseDelayMs) activeNow.add(uid);
        else lastActiveAt.delete(uid);
      }
      setActive((previous) => {
        if (
          previous.size === activeNow.size &&
          [...previous].every((uid) => activeNow.has(uid))
        )
          return previous;
        return activeNow;
      });
      frame = window.requestAnimationFrame(detect);
    };
    frame = window.requestAnimationFrame(detect);
    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      sources.forEach((source) => source.disconnect());
      analysers.forEach((analyser) => analyser.disconnect());
      silentGains.forEach((gain) => gain.disconnect());
    };
  }, [streams, audioContext]);
  return active;
}

export function VoiceRoom({
  serverId,
  channel,
  userId,
  profile,
  currentPresence,
  members,
  onOpenMembers,
  autoWatchScreen,
  onAutoWatchConsumed,
}: {
  serverId: string;
  channel: Channel;
  userId: string;
  profile: UserProfile;
  currentPresence: LivePresence;
  members: ServerMember[];
  onOpenMembers: () => void;
  autoWatchScreen: boolean;
  onAutoWatchConsumed: () => void;
}) {
  const stage = channel.type === "stage";
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [participantLoading, setParticipantLoading] = useState(true);
  const [participantError, setParticipantError] = useState("");
  const [presenceRetry, setPresenceRetry] = useState(0);
  const [peerStates, setPeerStates] = useState<Record<string, VoicePeerState>>({});
  const [roomNotice, setRoomNotice] = useState("");
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({});
  const [remoteStreamVersion, setRemoteStreamVersion] = useState(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [session, setSession] = useState<VoiceRoomSession | null>(null);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [receiveOnly, setReceiveOnly] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenReady, setScreenReady] = useState(false);
  const [screenPlaybackError, setScreenPlaybackError] = useState("");
  const [screenPlayAttempt, setScreenPlayAttempt] = useState(0);
  const [quality, setQuality] = useState<"low" | "balanced" | "high">(
    "balanced",
  );
  const [volume, setVolume] = useState(0.85);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [error, setError] = useState("");
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<VoiceRoomSession | null>(null);
  const mountedRef = useRef(true);
  const screenFrameRef = useRef<HTMLDivElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const participantIdsRef = useRef<Set<string> | null>(null);
  const participantNamesRef = useRef<Map<string, string>>(new Map());
  const autoWatchHandledRef = useRef(false);
  const roomNoticeTimer = useRef<number | undefined>(undefined);
  const hideControlsTimer = useRef<number | undefined>(undefined);
  const analyzedStreams = useMemo(() => localStream ? { ...remoteStreams, [userId]: localStream } : remoteStreams, [remoteStreams, localStream, userId]);
  const activeSpeakers = useActiveSpeakers(analyzedStreams, audioContext);
  const remoteScreenOwner = participants.find(
    (participant) => participant.sharingScreen && participant.uid !== userId,
  );
  const remoteScreenOwnerName = remoteScreenOwner
    ? members.find((member) => member.uid === remoteScreenOwner.uid)?.profile?.displayName ?? remoteScreenOwner.displayName
    : "";
  const activeScreenStream =
    screenStream ??
    (remoteScreenOwner ? (remoteStreams[remoteScreenOwner.uid] ?? null) : null);
  const handleParticipants = useCallback((next: VoiceParticipant[]) => {
    const previousIds = participantIdsRef.current;
    const nextIds = new Set(next.map((participant) => participant.uid));
    if (previousIds) {
      const arrived = next.find((participant) => participant.uid !== userId && !previousIds.has(participant.uid));
      const departedUid = [...previousIds].find((uid) => uid !== userId && !nextIds.has(uid));
      const departedName = departedUid ? participantNamesRef.current.get(departedUid) : undefined;
      if (arrived || departedUid) {
        setRoomNotice(arrived ? `${arrived.displayName} entrou na sala.` : `${departedName ?? "Uma pessoa"} saiu da sala.`);
        if (roomNoticeTimer.current) window.clearTimeout(roomNoticeTimer.current);
        roomNoticeTimer.current = window.setTimeout(() => setRoomNotice(""), 3500);
      }
    }
    participantIdsRef.current = nextIds;
    participantNamesRef.current = new Map(next.map((participant) => [participant.uid, participant.displayName]));
    setParticipants(next);
    setParticipantLoading(false);
    setParticipantError("");
  }, [userId]);
  useEffect(() => {
    setParticipantLoading(true);
    setParticipantError("");
    let received = false;
    const timer = window.setTimeout(() => {
      if (!received && participantIdsRef.current === null) {
        setParticipantLoading(false);
        setParticipantError("A lista de pessoas demorou para responder.");
      }
    }, 12000);
    try {
      const stop = subscribeVoiceRoomParticipants(serverId, channel.id, (items) => {
        received = true;
        window.clearTimeout(timer);
        handleParticipants(items);
      }, (issue) => {
        console.error("[Vorelio] Voice roster subscription failed", { code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown", message: issue.message, serverId, channelId: channel.id });
        window.clearTimeout(timer);
        setParticipantError("Não foi possível carregar as pessoas da sala.");
        setParticipantLoading(false);
      });
      return () => { window.clearTimeout(timer); stop(); };
    } catch (issue) {
      window.clearTimeout(timer);
      console.error("[Vorelio] Voice roster subscription setup failed", issue);
      setParticipantError("Não foi possível carregar as pessoas da sala.");
      setParticipantLoading(false);
      return;
    }
  }, [serverId, channel.id, handleParticipants, presenceRetry]);
  useEffect(() => {
    if (!roomNotice) return;
    return () => { if (roomNoticeTimer.current) window.clearTimeout(roomNoticeTimer.current); };
  }, [roomNotice]);
  useEffect(() => {
    const video = screenVideoRef.current;
    if (!activeScreenStream || !video) {
      setScreenReady(false);
      setScreenPlaybackError("");
      return;
    }
    setScreenReady(false);
    setScreenPlaybackError("");
    video.srcObject = activeScreenStream;
    const snapshot = (event: string) => {
      const state = { event, readyState: video.readyState, videoWidth: video.videoWidth, videoHeight: video.videoHeight, trackCount: activeScreenStream.getTracks().length };
      let debug = import.meta.env.DEV;
      try { debug ||= localStorage.getItem("vorelio-rtc-debug") === "1"; } catch { /* debug storage unavailable */ }
      if (debug) console.debug("[Vorelio RTC] screen video", state);
    };
    const markReady = (event: string) => {
      snapshot(event);
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setScreenReady(true);
        setScreenPlaybackError("");
      }
    };
    const onMetadata = () => markReady("loadedmetadata");
    const onData = () => markReady("loadeddata");
    const onPlaying = () => markReady("playing");
    const onError = () => {
      snapshot("error");
      setScreenPlaybackError("Não foi possível exibir a transmissão.");
    };
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("loadeddata", onData);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);
    const play = () => video.play().then(() => snapshot("play-resolved")).catch((issue: unknown) => {
      snapshot("play-rejected");
      setScreenPlaybackError(issue instanceof Error && issue.name === "NotAllowedError" ? "O navegador bloqueou a reprodução. Clique para assistir." : "Não foi possível iniciar a reprodução.");
    });
    void play();
    const timer = window.setTimeout(() => {
      if (video.videoWidth === 0) setScreenPlaybackError("A transmissão ainda não enviou o primeiro quadro.");
    }, 12000);
    return () => {
      window.clearTimeout(timer);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("loadeddata", onData);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
    };
  }, [activeScreenStream, remoteStreamVersion, screenPlayAttempt]);
  useEffect(() => {
    if (!activeScreenStream) {
      setControlsVisible(true);
      return;
    }
    setControlsVisible(true);
    const timer = window.setTimeout(() => setControlsVisible(false), 2800);
    return () => window.clearTimeout(timer);
  }, [activeScreenStream]);

  const leave = useCallback(async () => {
    const current = sessionRef.current;
    sessionRef.current = null;
    setSession(null);
    if (current) await current.leave();
    setRemoteStreams({});
    setPeerStates({});
    setLocalStream(null);
    setScreenStream(null);
    setCameraEnabled(false);
    setMuted(false);
    setReceiveOnly(false);
    setDeafened(false);
    const context = audioContextRef.current;
    audioContextRef.current = null;
    setAudioContext(null);
    if (context && context.state !== "closed")
      await context.close().catch(() => undefined);
  }, []);

  useEffect(
    () => () => {
      mountedRef.current = false;
      const current = sessionRef.current;
      sessionRef.current = null;
      if (current) void current.leave();
      const context = audioContextRef.current;
      audioContextRef.current = null;
      if (context && context.state !== "closed") void context.close();
      if (hideControlsTimer.current)
        window.clearTimeout(hideControlsTimer.current);
    },
    [],
  );

  async function join(muteOnJoin = false, receiveOnly = false) {
    if (joining || sessionRef.current) return;
    setJoining(true);
    setParticipantError("");
    setError("");
    let context: AudioContext | null = null;
    try {
      if (typeof AudioContext !== "undefined") {
        context = new AudioContext();
        audioContextRef.current = context;
        await context.resume().catch(() => undefined);
      }
      const next = await joinVoiceRoom(
        serverId,
        channel.id,
        { uid: userId, displayName: profile.displayName },
        {
          onParticipants: (nextParticipants) => {
            if (mountedRef.current) handleParticipants(nextParticipants);
          },
          onPresenceError: () => {
            if (!mountedRef.current) return;
            setParticipantError("Não foi possível atualizar a lista. Tente novamente.");
            setParticipantLoading(false);
          },
          onPeerState: (uid, state) => {
            if (mountedRef.current) setPeerStates((current) => ({ ...current, [uid]: state }));
          },
          onRemoteStream: (uid, stream) => {
            if (!mountedRef.current) return;
            setRemoteStreamVersion((version) => version + 1);
            setRemoteStreams((current) => {
              const updated = { ...current };
              if (stream) updated[uid] = stream;
              else delete updated[uid];
              return updated;
            });
          },
          onLocalStream: (stream) => {
            if (mountedRef.current) setLocalStream(stream);
          },
          onScreenShare: (stream) => {
            if (mountedRef.current) setScreenStream(stream);
          },
          onError: (message) => {
            if (mountedRef.current) setError(message);
          },
        },
        { muteOnJoin, receiveOnly },
      );
      if (!mountedRef.current) {
        await next.leave();
        return;
      }
      sessionRef.current = next;
      setSession(next);
      setLocalStream(next.localStream);
      setMuted(muteOnJoin || receiveOnly);
      setReceiveOnly(receiveOnly);
      setAudioContext(context);
    } catch (issue) {
      audioContextRef.current = null;
      if (context && context.state !== "closed")
        await context.close().catch(() => undefined);
      if (mountedRef.current) {
        setParticipantLoading(false);
        setError(friendlyUiError(issue, "Não foi possível entrar na sala."));
      }
    } finally {
      if (mountedRef.current) setJoining(false);
    }
  }

  async function toggleMicrophone() {
    if (!session) return;
    if (session.receiveOnly) {
      await leave();
      await join(false, false);
      return;
    }
    const next = !muted;
    try {
      await session.setMuted(next);
      setMuted(next);
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível alterar o microfone."));
    }
  }

  async function toggleDeafened() {
    if (!session) return;
    const next = !deafened;
    try {
      await session.setDeafened(next);
      setDeafened(next);
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível alterar o áudio recebido."));
    }
  }

  useEffect(() => {
    if (!session) return;
    const ownSpeaking = activeSpeakers.has(userId) && !muted;
    void session.setSpeaking(ownSpeaking).catch(() => undefined);
  }, [session, activeSpeakers, userId, muted]);

  async function toggleCamera() {
    if (!session || screenStream) return;
    try {
      const next = !cameraEnabled;
      const preview = await session.setCameraEnabled(next);
      setCameraEnabled(next);
      if (preview) setLocalStream(preview);
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível ativar a câmera."));
    }
  }

  async function shareScreen() {
    if (!session || screenStream) return;
    if (remoteScreenOwner) {
      setError(`${remoteScreenOwnerName} está compartilhando a tela. Aguarde o fim para transmitir.`);
      return;
    }
    setError("");
    try {
      const stream = await session.startScreenShare();
      setScreenStream(stream);
      setControlsVisible(true);
    } catch (issue) {
      setError(friendlyUiError(issue, "O navegador não permitiu compartilhar a tela."));
    }
  }

  async function stopScreen() {
    if (!session) return;
    try {
      await session.stopScreenShare();
      setScreenStream(null);
      setControlsVisible(true);
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível encerrar a transmissão."));
    }
  }

  function revealScreenControls() {
    setControlsVisible(true);
    if (hideControlsTimer.current)
      window.clearTimeout(hideControlsTimer.current);
    if (activeScreenStream)
      hideControlsTimer.current = window.setTimeout(
        () => setControlsVisible(false),
        2800,
      );
  }

  async function retryScreenPlayback() {
    setScreenPlaybackError("");
    setScreenReady(false);
    setScreenPlayAttempt((value) => value + 1);
    try { await session?.retryConnections(); }
    catch (issue) { setScreenPlaybackError(friendlyUiError(issue, "Não foi possível reconectar à transmissão.")); }
  }

  async function clickToWatch() {
    const video = screenVideoRef.current;
    if (!video) return;
    setScreenPlaybackError("");
    try {
      await video.play();
      if (video.videoWidth > 0) setScreenReady(true);
    } catch {
      setScreenPlaybackError("O navegador ainda está bloqueando a reprodução. Tente novamente.");
    }
  }

  async function retryRoster() {
    setParticipantError("");
    setPresenceRetry((value) => value + 1);
    if (sessionRef.current) {
      const shouldMute = muted;
      const wasReceiveOnly = receiveOnly;
      await leave();
      await join(shouldMute, wasReceiveOnly);
    }
  }

  async function watchScreen() {
    if (!sessionRef.current) {
      await join(true, true);
      return;
    }
    screenFrameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (activeScreenStream) await clickToWatch();
    else await retryScreenPlayback();
  }

  useEffect(() => {
    if (!autoWatchScreen) {
      autoWatchHandledRef.current = false;
      return;
    }
    if (autoWatchHandledRef.current) return;
    autoWatchHandledRef.current = true;
    onAutoWatchConsumed();
    void watchScreen();
  }, [autoWatchScreen, onAutoWatchConsumed]);

  async function changeQuality(value: "low" | "balanced" | "high") {
    setQuality(value);
    try {
      await session?.setQuality(value);
    } catch {
      setError("A rede não permitiu alterar a qualidade da transmissão.");
    }
  }

  const joined = Boolean(session);
  const remoteScreenState = remoteScreenOwner ? peerStates[remoteScreenOwner.uid] : undefined;
  const remoteConnectionFailed = remoteScreenState?.connectionState === "failed" || remoteScreenState?.iceConnectionState === "failed";
  const sharingBrowserTab = screenStream?.getVideoTracks()[0]?.getSettings().displaySurface === "browser";
  const visibleParticipants = participants.length ? participants : [];
  return (
    <section className="voice-room" aria-labelledby="voice-room-title">
      <header className="voice-room__header">
        <div className="voice-room__heading">
          <span className="voice-room__icon">
            {stage ? <MonitorUp size={18} /> : <Headphones size={18} />}
          </span>
          <div>
            <div className="voice-room__eyebrow">
              {stage ? "PALCO DA COMUNIDADE" : "SALA DE VOZ"}
            </div>
            <h1 id="voice-room-title">{channel.name}</h1>
          </div>
        </div>
        <div className="voice-room__header-meta">
          <button className="members-open-button" aria-label="Mostrar membros" onClick={onOpenMembers}><Users size={16} /></button>
          <Badge
            tone={joined ? "success" : "neutral"}
            icon={<Radio size={13} />}
          >
            {joined ? "Conectado" : "Pronto para entrar"}
          </Badge>
          {joined && (
            <Badge tone="neutral">
              {participants.length}/{5} pessoas
            </Badge>
          )}
        </div>
      </header>

      {error && (
        <div className="voice-room__error" role="alert">
          {error}
          <button onClick={() => setError("")} aria-label="Fechar aviso">
            ×
          </button>
        </div>
      )}

      {roomNotice && <div className="voice-room__notice" role="status">{roomNotice}</div>}
      <div className="voice-room__body">
        <div className="voice-room__main">
          {activeScreenStream ? (
            <div
              className={`voice-screen-frame ${controlsVisible ? "voice-screen-frame--controls" : ""}`}
              ref={screenFrameRef}
              onMouseMove={revealScreenControls}
              onMouseEnter={revealScreenControls}
            >
              <video
                className="voice-screen-frame__video"
                autoPlay
                playsInline
                muted
                ref={screenVideoRef}
                aria-label="Prévia da tela compartilhada"
              />
              {!screenReady && <div className="voice-screen-state" role={screenPlaybackError ? "alert" : "status"}>
                {screenPlaybackError ? <AlertCircle size={20} /> : <LoaderCircle className="spin" size={20} />}
                <span>{screenPlaybackError ? `Não foi possível exibir a transmissão. ${screenPlaybackError}` : "Conectando à transmissão…"}</span>
                {screenPlaybackError?.includes("bloqueou") && <Button size="sm" onClick={() => void clickToWatch()}>Clique para assistir</Button>}
                <Button variant="secondary" size="sm" onClick={() => void retryScreenPlayback()}>Tentar novamente</Button>
              </div>}
              <div className="voice-screen-frame__label">
                <span className="voice-screen-live" />{" "}
                {screenStream
                  ? "Você está compartilhando sua tela"
                  : `${remoteScreenOwnerName || "Uma pessoa"} está compartilhando a tela`}
                {sharingBrowserTab && <small className="voice-screen-tab-tip">Em abas, alguns navegadores só enviam novos quadros quando ela está ativa.</small>}
              </div>
              <div className="voice-screen-controls">
                <button
                  onClick={() =>
                    void screenFrameRef.current?.requestFullscreen()
                  }
                  title="Tela cheia"
                  aria-label="Tela cheia"
                >
                  <Maximize2 size={15} />
                </button>
                <label
                  className="voice-volume-control"
                  aria-label="Volume dos participantes"
                >
                  <Volume2 size={15} />
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={volume}
                    onChange={(event) => setVolume(Number(event.target.value))}
                  />
                </label>
                {screenStream && (
                  <Select
                    id="screen-quality"
                    className="voice-screen-quality"
                    aria-label="Qualidade da transmissão"
                    value={quality}
                    onChange={(event) =>
                      void changeQuality(event.target.value as typeof quality)
                    }
                    options={[
                      { value: "low", label: "Economia" },
                      { value: "balanced", label: "Equilibrada" },
                      { value: "high", label: "Alta qualidade" },
                    ]}
                  />
                )}
                {screenStream && (
                  <button
                    className="voice-screen-stop"
                    onClick={() => void stopScreen()}
                    title="Parar transmissão"
                    aria-label="Parar transmissão"
                  >
                    <PhoneOff size={15} />
                  </button>
                )}
              </div>
            </div>
          ) : remoteScreenOwner ? (
            <div className="voice-screen-frame voice-screen-waiting" ref={screenFrameRef}>
              <div className="voice-screen-state" role={remoteConnectionFailed ? "alert" : "status"}>
                {remoteConnectionFailed ? <AlertCircle size={20} /> : <LoaderCircle className="spin" size={20} />}
                <span>{remoteConnectionFailed ? `Não foi possível exibir a transmissão de ${remoteScreenOwnerName}.` : `Conectando à transmissão de ${remoteScreenOwnerName}…`}</span>
                <Button size="sm" disabled={joining} onClick={() => void watchScreen()}>{joining ? "Conectando…" : "Assistir"}</Button>
                {session && <Button variant="secondary" size="sm" onClick={() => void retryScreenPlayback()}>Tentar novamente</Button>}
              </div>
            </div>
          ) : (
            <div className="voice-room__stage">
              <div className="voice-room__stage-glow" />
              {!joined ? (
                <div className="voice-room__welcome">
                  <div className="voice-room__welcome-mark">
                    <AudioLines size={26} />
                  </div>
                  <Badge tone="accent">Áudio e tela em tempo real</Badge>
                  <h2>
                    {stage
                      ? "Apresente uma ideia em conjunto."
                      : "A conversa continua por voz."}
                  </h2>
                  <p>
                    Entre para conversar com as pessoas da comunidade. Você
                    controla microfone, câmera e tela quando estiver na sala.
                  </p>
                  <Button
                    size="lg"
                    onClick={() => void join()}
                    disabled={joining}
                    leading={<Headphones size={17} />}
                    trailing={
                      joining ? (
                        <span className="auth-spinner" />
                      ) : (
                        <Check size={16} />
                      )
                    }
                  >
                    {joining
                      ? "Conectando à sala…"
                      : stage
                        ? "Entrar no palco"
                        : "Entrar na sala"}
                  </Button>
                  <small>
                    Até 5 pessoas por sala.
                  </small>
                </div>
              ) : (
                <div className="voice-participant-grid">
                  {visibleParticipants.map((participant) => {
                    const member = members.find(
                      (item) => item.uid === participant.uid,
                    );
                    const isSelf = participant.uid === userId;
                    const displayName = member?.profile?.displayName ?? participant.displayName;
                    const stream = isSelf
                      ? localStream
                      : remoteStreams[participant.uid];
                    const hasVideo = Boolean(
                      stream
                        ?.getVideoTracks()
                        .some((track) => track.readyState === "live"),
                    );
                    const speaking =
                      activeSpeakers.has(participant.uid) &&
                      !participant.muted &&
                      !participant.deafened;
                    return (
                      <article
                        className={`voice-participant ${speaking ? "voice-participant--speaking" : ""} ${hasVideo ? "voice-participant--video" : ""}`}
                        key={`${participant.uid}:${participant.sessionId}`}
                      >
                        <AvatarWithStatus
                          path={member?.profile?.avatarDataUrl ?? (isSelf ? profile.avatarDataUrl : null)}
                          name={displayName}
                          seed={participant.uid}
                          size="lg"
                          presence={isSelf ? currentPresence : member?.presence}
                          ringColor="var(--surface-1)"
                          className={speaking ? "voice-participant__avatar--speaking" : ""}
                        />
                        {stream && hasVideo && <ParticipantVideo key={stream.id} stream={stream} name={displayName} />}
                        <div className="voice-participant__name">
                          <span>
                            {displayName}
                            {isSelf ? " (você)" : ""}
                          </span>
                          <span className="voice-participant__badges">
                            {participant.muted ? (
                              <MicOff
                                size={13}
                                aria-label="Microfone desligado"
                              />
                            ) : (
                              <Mic size={13} aria-label="Microfone ligado" />
                            )}
                            {participant.deafened && <Headphones size={13} aria-label="Áudio desativado" />}
                            {participant.sharingScreen && (
                              <MonitorUp size={13} aria-label="Compartilhando tela" />
                            )}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {joined && (
            <div className="voice-room__local-state">
              <span>
                <Signal size={14} /> Conectado à sala
              </span>
              <span>
                {screenStream
                  ? "Sua tela compartilhada"
                  : remoteScreenOwner
                    ? `${remoteScreenOwnerName} compartilha a tela`
                    : cameraEnabled
                      ? "Câmera ligada"
                      : "Áudio conectado"}
              </span>
            </div>
          )}
        </div>
        <aside className="voice-room__side">
          <div className="voice-room__side-head">
            <div>
              <b>Pessoas na sala</b>
              <small>
                {participantLoading ? "Carregando pessoas…" : participantError ? "Lista indisponível" : participants.length === 0 ? "Ainda não há ninguém conectado" : `${participants.length} ${participants.length === 1 ? "pessoa conectada" : "pessoas conectadas"}`}
              </small>
            </div>
            <UsersIcon />
          </div>
          {participantLoading ? (
            <div className="voice-room__people-loading" aria-label="Carregando pessoas"><i /><i /><i /></div>
          ) : participantError ? (
            <div className="voice-room__people-error" role="alert"><AlertCircle size={15} /><span>{participantError}</span><button type="button" onClick={() => void retryRoster()}><RotateCcw size={13} />Tentar novamente</button></div>
          ) : participants.length > 0 ? (
            <div className="voice-room__people">
              {participants.map((participant) => {
                const member = members.find(
                  (item) => item.uid === participant.uid,
                );
                const displayName = member?.profile?.displayName ?? participant.displayName;
                return (
                  <div
                    className={`voice-room__person ${participant.speaking && !participant.muted ? "voice-room__person--speaking" : ""}`}
                    key={`${participant.uid}:${participant.sessionId}`}
                  >
                    <AvatarWithStatus
                      path={member?.profile?.avatarDataUrl ?? (participant.uid === userId ? profile.avatarDataUrl : null)}
                      name={displayName}
                      seed={participant.uid}
                      size="md"
                      presence={participant.uid === userId ? currentPresence : member?.presence}
                      ringColor="var(--surface-1)"
                    />
                    <span>
                      <b>
                        {displayName}
                        {participant.uid === userId ? " (você)" : ""}
                      </b>
                      <small>
                        {participant.sharingScreen
                          ? "Compartilhando tela"
                          : participant.deafened
                            ? "Áudio desativado"
                            : participant.muted
                              ? "Microfone desligado"
                              : participant.speaking
                                ? "Falando"
                                : "Na conversa"}
                      </small>
                    </span>
                    {participant.muted ? <MicOff size={14} aria-label="Microfone desligado" /> : <Mic size={14} aria-label="Microfone ligado" />}
                    {participant.deafened && <Headphones size={14} aria-label="Áudio desativado" />}
                    {participant.sharingScreen && <button className="voice-watch-button" type="button" onClick={() => void watchScreen()}>Assistir</button>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="voice-room__empty">
              <UsersIcon />
              <p>Ainda não há ninguém conectado. Quando alguém entrar, aparecerá aqui.</p>
            </div>
          )}
          <div className="voice-room__privacy">
            <ShieldCheck size={15} />
            <span>
              A sala é privada para quem faz parte da comunidade.
            </span>
          </div>
          {joined && (
            <div className="voice-room__actions">
              <Button
                variant={muted ? "danger" : "secondary"}
                size="sm"
                leading={muted ? <MicOff size={15} /> : <Mic size={15} />}
                onClick={() => void toggleMicrophone()}
              >
                {muted ? "Ativar mic" : "Silenciar"}
              </Button>
              <Button
                variant={deafened ? "danger" : "secondary"}
                size="sm"
                leading={
                  deafened ? <VolumeX size={15} /> : <Volume2 size={15} />
                }
                onClick={() => void toggleDeafened()}
              >
                {deafened ? "Ouvir" : "Ensurdecer"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leading={
                  cameraEnabled ? <CameraOff size={15} /> : <Camera size={15} />
                }
                disabled={Boolean(screenStream)}
                onClick={() => void toggleCamera()}
              >
                {cameraEnabled ? "Parar câmera" : "Câmera"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leading={<ScreenShare size={15} />}
                onClick={() => void shareScreen()}
                disabled={Boolean(screenStream || remoteScreenOwner)}
                title={remoteScreenOwner ? `${remoteScreenOwnerName} está compartilhando a tela` : "Compartilhar tela"}
              >
                Compartilhar tela
              </Button>
              <Button
                variant="danger"
                size="sm"
                leading={<PhoneOff size={15} />}
                onClick={() => void leave()}
              >
                Sair da sala
              </Button>
            </div>
          )}
        </aside>
      </div>
      {joined && (
        <div className="voice-audio-sinks" aria-hidden="true">
          {Object.entries(remoteStreams).map(([uid, stream]) => (
            <RemoteMedia
              key={uid}
              stream={stream}
              muted={deafened}
              volume={volume}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function UsersIcon() {
  return <Headphones size={16} />;
}
