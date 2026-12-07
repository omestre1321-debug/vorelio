import {
  AudioLines,
  Headphones,
  Maximize2,
  Mic,
  MonitorUp,
  Radio,
  Settings2,
  ShieldCheck,
  Square,
  Video,
  Volume2,
} from "lucide-react";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { BRAND_SYMBOL } from "../utils/assets";
import type { Channel } from "../types/models";
export function VoiceStagePreview({ channel }: { channel: Channel }) {
  const stage = channel.type === "stage";
  return (
    <section className="room-preview" aria-labelledby="room-preview-title">
      <header className="room-preview__header">
        <div>
          <Badge tone="warning" icon={<Radio size={13} />}>
            Recurso em desenvolvimento
          </Badge>
          <h1 id="room-preview-title">
            {stage ? "Palco da comunidade" : "Sala de voz"}
          </h1>
          <p>
            {stage
              ? "Um lugar para apresentar ideias e compartilhar a tela."
              : "Entre para conversar ao vivo com a sua comunidade."}
          </p>
        </div>
        <Badge tone="neutral">#{channel.name}</Badge>
      </header>
      <div className="room-preview__body">
        <div className="room-stage">
          <div className="room-stage__grid" />
          <div className="room-stage__halo room-stage__halo--one" />
          <div className="room-stage__halo room-stage__halo--two" />
          <div className="room-stage__mark">
            <img src={BRAND_SYMBOL} alt="" />
          </div>
          <div className="room-stage__avatar room-stage__avatar--one">
            <Headphones size={19} />
          </div>
          <div className="room-stage__avatar room-stage__avatar--two">
            <MonitorUp size={18} />
          </div>
          <div className="room-stage__notice">
            <ShieldCheck size={15} />
            <span>
              <b>Prévia de interface</b>
              <small>Não há chamada ou transmissão ativa</small>
            </span>
          </div>
          <span className="room-stage__caption">
            <AudioLines size={14} /> O espaço está pronto para receber a
            conversa
          </span>
          <div className="room-stage__controls">
            <button disabled title="Tela cheia" aria-label="Tela cheia">
              <Maximize2 size={14} />
            </button>
            <button disabled title="Volume" aria-label="Volume">
              <Volume2 size={14} />
            </button>
            <button disabled title="Qualidade" aria-label="Qualidade">
              HD
            </button>
            <button
              disabled
              title="Parar transmissão"
              aria-label="Parar transmissão"
            >
              <Square size={12} />
            </button>
            <button disabled title="Configurações" aria-label="Configurações">
              <Settings2 size={14} />
            </button>
          </div>
        </div>
        <aside className="room-preview__side">
          <div className="room-preview__icon">
            {stage ? <MonitorUp size={20} /> : <Headphones size={20} />}
          </div>
          <h2>
            {stage
              ? "A tela vai entrar na conversa."
              : "A voz aproxima as ideias."}
          </h2>
          <p>
            Estamos finalizando a conexão ao vivo e os controles de dispositivo.
            Nenhum microfone ou tela será compartilhado nesta prévia.
          </p>
          <div className="room-preview__features">
            <span>
              <Mic size={15} /> Microfone e áudio
            </span>
            <span>
              <Video size={15} /> Câmera opcional
            </span>
            <span>
              <MonitorUp size={15} /> Compartilhar tela
            </span>
          </div>
          <Button
            size="md"
            disabled
            leading={stage ? <MonitorUp size={16} /> : <Headphones size={16} />}
          >
            {stage ? "Transmitir tela" : "Entrar na sala"}
          </Button>
          <small className="room-preview__privacy">
            Os controles serão ativados quando o WebRTC estiver implementado.
          </small>
        </aside>
      </div>
    </section>
  );
}
