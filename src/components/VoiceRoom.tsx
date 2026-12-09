import { useCallback, useEffect, useRef, useState } from "react";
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
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Select } from "./ui/Select";
import {
  joinVoiceRoom,
  type VoiceParticipant,
  type VoiceRoomSession,
} from "../services/voice";
import type { Channel, LivePresence, ServerMember, UserProfile } from "../types/models";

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
    const detect = () => {
      if (!running) return;
      const activeNow = new Set<string>();
      for (const [uid, analyser] of analysers) {
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) {
          const value = (sample - 128) / 128;
          energy += value * value;
        }
        if (Math.sqrt(energy / samples.length) > 0.035) activeNow.add(uid);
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
}: {
  serverId: string;
  channel: Channel;
  userId: string;
  profile: UserProfile;
  currentPresence: LivePresence;
  members: ServerMember[];
  onOpenMembers: () => void;
}) {
  const stage = channel.type === "stage";
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({});
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [session, setSession] = useState<VoiceRoomSession | null>(null);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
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
  const hideControlsTimer = useRef<number | undefined>(undefined);
  const activeSpeakers = useActiveSpeakers(remoteStreams, audioContext);
  const remoteScreenOwner = participants.find(
    (participant) => participant.sharingScreen && participant.uid !== userId,
  );
  const activeScreenStream =
    screenStream ??
    (remoteScreenOwner ? (remoteStreams[remoteScreenOwner.uid] ?? null) : null);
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
    setParticipants([]);
    setRemoteStreams({});
    setLocalStream(null);
    setScreenStream(null);
    setCameraEnabled(false);
    setMuted(false);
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

  async function join() {
    if (joining || sessionRef.current) return;
    setJoining(true);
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
            if (mountedRef.current) setParticipants(nextParticipants);
          },
          onRemoteStream: (uid, stream) => {
            if (!mountedRef.current) return;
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
      );
      if (!mountedRef.current) {
        await next.leave();
        return;
      }
      sessionRef.current = next;
      setSession(next);
      setLocalStream(next.localStream);
      setAudioContext(context);
    } catch (issue) {
      audioContextRef.current = null;
      if (context && context.state !== "closed")
        await context.close().catch(() => undefined);
      if (mountedRef.current)
        setError(
          issue instanceof Error
            ? issue.message
            : "Não foi possível entrar na sala.",
        );
    } finally {
      if (mountedRef.current) setJoining(false);
    }
  }

  async function toggleMicrophone() {
    if (!session) return;
    const next = !muted;
    try {
      await session.setMuted(next);
      setMuted(next);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível alterar o microfone.",
      );
    }
  }

  async function toggleCamera() {
    if (!session || screenStream) return;
    try {
      const next = !cameraEnabled;
      const preview = await session.setCameraEnabled(next);
      setCameraEnabled(next);
      if (preview) setLocalStream(preview);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível ativar a câmera.",
      );
    }
  }

  async function shareScreen() {
    if (!session || screenStream) return;
    setError("");
    try {
      const stream = await session.startScreenShare();
      setScreenStream(stream);
      setControlsVisible(true);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "O navegador não permitiu compartilhar a tela.",
      );
    }
  }

  async function stopScreen() {
    if (!session) return;
    try {
      await session.stopScreenShare();
      setScreenStream(null);
      setControlsVisible(true);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível encerrar a transmissão.",
      );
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

  async function changeQuality(value: "low" | "balanced" | "high") {
    setQuality(value);
    try {
      await session?.setQuality(value);
    } catch {
      setError("A rede não permitiu alterar a qualidade da transmissão.");
    }
  }

  const joined = Boolean(session);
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
                ref={(element) => {
                  if (element) element.srcObject = activeScreenStream;
                }}
                aria-label="Prévia da tela compartilhada"
              />
              <div className="voice-screen-frame__label">
                <span className="voice-screen-live" />{" "}
                {screenStream
                  ? "Você está compartilhando sua tela"
                  : `${remoteScreenOwner?.displayName ?? "Uma pessoa"} está compartilhando a tela`}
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
                    Até 5 participantes nesta versão · conexões diretas entre
                    navegadores
                  </small>
                </div>
              ) : (
                <div className="voice-participant-grid">
                  {visibleParticipants.map((participant) => {
                    const member = members.find(
                      (item) => item.uid === participant.uid,
                    );
                    const isSelf = participant.uid === userId;
                    const stream = isSelf
                      ? localStream
                      : remoteStreams[participant.uid];
                    const hasVideo = Boolean(
                      stream
                        ?.getVideoTracks()
                        .some((track) => track.readyState === "live"),
                    );
                    const speaking =
                      !isSelf &&
                      activeSpeakers.has(participant.uid) &&
                      !participant.muted &&
                      !deafened;
                    return (
                      <article
                        className={`voice-participant ${speaking ? "voice-participant--speaking" : ""} ${hasVideo ? "voice-participant--video" : ""}`}
                        key={`${participant.uid}:${participant.sessionId}`}
                      >
                        {stream && hasVideo ? (
                          <video
                            className="voice-participant__video"
                            autoPlay
                            playsInline
                            muted
                            ref={(element) => {
                              if (element) element.srcObject = stream;
                            }}
                            aria-label={`Vídeo de ${participant.displayName}`}
                          />
                        ) : (
                          <Avatar
                            path={
                              member?.profile?.avatarDataUrl ??
                              (isSelf ? profile.avatarDataUrl : null)
                            }
                            name={participant.displayName}
                            seed={participant.uid}
                            size="lg"
                            presence={
                              isSelf ? currentPresence : member?.presence
                            }
                          />
                        )}
                        <div className="voice-participant__name">
                          <span>
                            {participant.displayName}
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
                            {participant.sharingScreen && (
                              <MonitorUp
                                size={13}
                                aria-label="Compartilhando tela"
                              />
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
                <Signal size={14} /> Conexão direta ativa
              </span>
              <span>
                {screenStream
                  ? "Sua tela compartilhada"
                  : remoteScreenOwner
                    ? `${remoteScreenOwner.displayName} compartilha a tela`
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
                {joined
                  ? `${participants.length} de 5`
                  : "Ainda não há ninguém conectado"}
              </small>
            </div>
            <UsersIcon />
          </div>
          {joined ? (
            <div className="voice-room__people">
              {participants.map((participant) => {
                const member = members.find(
                  (item) => item.uid === participant.uid,
                );
                return (
                  <div
                    className="voice-room__person"
                    key={`${participant.uid}:${participant.sessionId}`}
                  >
                    <Avatar
                      path={
                        member?.profile?.avatarDataUrl ??
                        (participant.uid === userId
                          ? profile.avatarDataUrl
                          : null)
                      }
                      name={participant.displayName}
                      seed={participant.uid}
                      size="md"
                      presence={
                        participant.uid === userId
                          ? currentPresence
                          : member?.presence
                      }
                    />
                    <span>
                      <b>
                        {participant.displayName}
                        {participant.uid === userId ? " (você)" : ""}
                      </b>
                      <small>
                        {participant.sharingScreen
                          ? "Compartilhando tela"
                          : participant.muted
                            ? "Microfone desligado"
                            : "Na conversa"}
                      </small>
                    </span>
                    {participant.muted ? (
                      <MicOff size={14} />
                    ) : (
                      <Mic size={14} />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="voice-room__empty">
              <UsersIcon />
              <p>Quando alguém entrar, aparecerá aqui.</p>
            </div>
          )}
          <div className="voice-room__privacy">
            <ShieldCheck size={15} />
            <span>
              Áudio e vídeo trafegam entre navegadores; a sinalização passa pelo
              Firebase. Redes restritivas podem exigir TURN.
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
                onClick={() => setDeafened((value) => !value)}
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
                disabled={Boolean(screenStream)}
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
