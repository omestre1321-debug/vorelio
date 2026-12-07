import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Headphones,
  Heart,
  Maximize2,
  Menu,
  MessageSquareText,
  Moon,
  MonitorUp,
  MoreHorizontal,
  Play,
  ShieldCheck,
  Square,
  Star,
  Sun,
  UsersRound,
  Volume2,
  X,
} from "lucide-react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Container, Section } from "../components/ui/Layout";
import { BRAND_LOCKUP, BRAND_SYMBOL } from "../utils/assets";

type AuthMode = "login" | "register";
const features = [
  {
    icon: MessageSquareText,
    title: "Conversas com contexto",
    copy: "Canais e mensagens pensados para encontrar a conversa certa sem ruído.",
    status: "Disponível",
    tone: "success" as const,
  },
  {
    icon: Headphones,
    title: "Voz que aproxima",
    copy: "Converse com microfone, câmera opcional e controles de áudio em salas ao vivo.",
    status: "Beta · até 5 pessoas",
    tone: "success" as const,
  },
  {
    icon: MonitorUp,
    title: "Tela em conjunto",
    copy: "Mostre sua tela para a sala e ajuste volume, qualidade e tela cheia.",
    status: "Beta P2P",
    tone: "success" as const,
  },
  {
    icon: UsersRound,
    title: "Comunidades próprias",
    copy: "Servidores, canais e convites para dar forma ao espaço do seu grupo.",
    status: "Disponível",
    tone: "success" as const,
  },
  {
    icon: ShieldCheck,
    title: "Papéis e cuidado",
    copy: "Permissões organizadas para manter cada conversa no lugar certo.",
    status: "Base disponível",
    tone: "accent" as const,
  },
];
const questions = [
  {
    q: "O Vorelio funciona no navegador?",
    a: "Sim. O Vorelio é um site responsivo; você acessa suas comunidades pelo navegador, sem instalar um aplicativo.",
  },
  {
    q: "Posso criar um servidor privado?",
    a: "Sim. Crie uma comunidade e convide pessoas pelo link. As conversas e os canais são protegidos pelas regras do Firebase.",
  },
  {
    q: "Voz e transmissão de tela já funcionam?",
    a: "Voz, câmera e compartilhamento P2P estão implementados para salas pequenas (até cinco pessoas). Você precisa publicar as Rules atuais do Firestore e Realtime Database; algumas redes também exigem um servidor TURN.",
  },
  {
    q: "O Vorelio usa Firebase Storage?",
    a: "Não. O projeto guarda avatares, ícones e anexos pequenos no Firestore, com limites de tamanho para evitar arquivos grandes.",
  },
];
export function LandingPage({
  onAuth,
  theme,
  onToggleTheme,
}: {
  onAuth: (mode: AuthMode) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const start = (mode: AuthMode) => {
    setMenuOpen(false);
    onAuth(mode);
  };
  return (
    <div className="landing-shell">
      <header className="landing-nav-wrap">
        <nav className="landing-nav" aria-label="Navegação principal">
          <a className="landing-brand" href="#top" aria-label="Vorelio, início">
            <img src={BRAND_LOCKUP} alt="Vorelio" />
          </a>
          <div
            className={`landing-links ${menuOpen ? "landing-links--open" : ""}`}
          >
            <a href="#recursos" onClick={() => setMenuOpen(false)}>
              Recursos
            </a>
            <a href="#transmissao" onClick={() => setMenuOpen(false)}>
              Voz e tela
            </a>
            <a href="#sobre" onClick={() => setMenuOpen(false)}>
              Manifesto
            </a>
            <a href="#faq" onClick={() => setMenuOpen(false)}>
              FAQ
            </a>
          </div>
          <div className="landing-nav-actions">
            <button
              className="theme-toggle"
              onClick={onToggleTheme}
              aria-label={
                theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
              }
              title={theme === "dark" ? "Tema claro" : "Tema escuro"}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Button variant="ghost" size="sm" onClick={() => start("login")}>
              Entrar
            </Button>
            <Button
              size="sm"
              trailing={<ArrowRight size={15} />}
              onClick={() => start("register")}
            >
              Criar conta
            </Button>
          </div>
          <button
            className="landing-menu-toggle"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </nav>
      </header>
      <main id="top">
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="hero-glow hero-glow--one" />
          <div className="hero-glow hero-glow--two" />
          <div className="hero-copy">
            <Badge tone="accent" icon={<span className="status-pulse" />}>
              Um lugar para estar junto
            </Badge>
            <h1 id="hero-title">
              Seu espaço.
              <br />
              <span>Sua comunidade.</span>
              <br />
              Seu ritmo.
            </h1>
            <p>
              Conversas organizadas, pessoas próximas e ideias em movimento. Um
              espaço digital feito para a comunidade que você quer construir.
            </p>
            <div className="hero-actions">
              <Button
                size="lg"
                onClick={() => start("register")}
                trailing={<ArrowRight size={17} />}
              >
                Criar minha comunidade
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() =>
                  document
                    .getElementById("recursos")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
                leading={<Play size={15} fill="currentColor" />}
              >
                Conhecer o Vorelio
              </Button>
            </div>
            <div className="hero-trust">
              <span>
                <Check size={14} /> No navegador
              </span>
              <span>
                <Check size={14} /> Sem instalar nada
              </span>
              <span>
                <Check size={14} /> Controle do seu espaço
              </span>
            </div>
          </div>
          <div
            className="hero-product"
            aria-label="Prévia ilustrativa da interface Vorelio"
          >
            <div className="product-shadow" />
            <Badge className="hero-preview-label" tone="neutral">
              Prévia ilustrativa do produto
            </Badge>
            <div className="product-window">
              <div className="product-topbar">
                <div className="window-dots">
                  <i />
                  <i />
                  <i />
                </div>
                <span>vorelio.app / atelier-norte</span>
                <span className="product-presence">
                  <i /> comunidade ativa
                </span>
              </div>
              <div className="product-layout">
                <div className="product-rail">
                  <img src={BRAND_SYMBOL} alt="" />
                  <span className="product-rail-active">AN</span>
                  <span>+ </span>
                  <b />
                </div>
                <div className="product-channels">
                  <div className="product-server">
                    <span className="product-server-mark">A</span>
                    <div>
                      <b>Ateliê Norte</b>
                      <small>Seu espaço criativo</small>
                    </div>
                    <ChevronDown size={14} />
                  </div>
                  <small className="product-section-label">PROJETO</small>
                  <span className="product-channel product-channel-active">
                    # geral
                  </span>
                  <span className="product-channel"># referências</span>
                  <span className="product-channel"># rascunhos</span>
                  <small className="product-section-label product-voice-label">
                    ENCONTROS
                  </small>
                  <span className="product-channel">
                    <Headphones size={13} /> sala tranquila
                  </span>
                  <div className="product-user">
                    <span className="product-avatar">M</span>
                    <span>
                      <b>Marina Costa</b>
                      <small>online agora</small>
                    </span>
                    <span className="product-user-actions">
                      <MoreHorizontal size={16} />
                    </span>
                  </div>
                </div>
                <div className="product-chat">
                  <div className="product-chat-head">
                    <div>
                      <b># geral</b>
                      <small>Uma conversa aberta para todo mundo</small>
                    </div>
                    <Badge tone="success">AO VIVO</Badge>
                  </div>
                  <div className="product-feed">
                    <div className="product-day">HOJE · 10:42</div>
                    <div className="product-message">
                      <span className="product-avatar product-avatar--mint">
                        L
                      </span>
                      <div>
                        <b>
                          Lucas Ferreira <small>10:42</small>
                        </b>
                        <p>
                          Subi uma primeira direção para a identidade. O que
                          vocês sentem quando olham para ela?
                        </p>
                      </div>
                    </div>
                    <div className="product-message product-message--reply">
                      <span className="product-avatar product-avatar--violet">
                        J
                      </span>
                      <div>
                        <b>
                          Joana Martins <small>10:44</small>
                        </b>
                        <p>
                          Tem personalidade sem ficar pesado. A paleta funciona
                          muito bem com o espaço.
                        </p>
                        <span className="product-reaction">
                          <Heart size={11} fill="currentColor" /> 3
                        </span>
                      </div>
                    </div>
                    <div className="product-share-card">
                      <div className="share-preview">
                        <div className="share-art">
                          <span />
                          <i />
                          <b />
                        </div>
                        <span className="share-play">
                          <Play size={14} fill="currentColor" />
                        </span>
                      </div>
                      <div className="share-copy">
                        <small>
                          <MonitorUp size={12} /> PRÉVIA DE TELA
                        </small>
                        <b>Uma ideia, vista em conjunto</b>
                        <span>Mockup ilustrativo · transmissão P2P</span>
                      </div>
                    </div>
                    <div className="product-composer">
                      <span>Escreva para # geral</span>
                      <button aria-label="Enviar mensagem" tabIndex={-1}>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="hero-float hero-float--top">
              <span className="hero-float-icon">
                <UsersRound size={16} />
              </span>
              <span>
                <b>Um espaço que é seu</b>
                <small>e de quem você convidar</small>
              </span>
            </div>
            <div className="hero-float hero-float--bottom">
              <span className="hero-float-dot" />
              <span>
                <b>Ideias em movimento</b>
                <small>no ritmo da comunidade</small>
              </span>
            </div>
            <div className="hero-orbit hero-orbit--a" />
            <div className="hero-orbit hero-orbit--b" />
          </div>
          <a className="hero-scroll" href="#recursos">
            <span>Explore o Vorelio</span>
            <ArrowDown size={14} />
          </a>
        </section>
        <Section
          className="landing-section feature-section"
          id="recursos"
          spacing={9}
        >
          <div className="section-heading">
            <Badge tone="accent">Feito para boas conversas</Badge>
            <h2>
              Uma comunidade,
              <br />
              <span>muitas formas de estar junto.</span>
            </h2>
            <p>
              Ferramentas essenciais com espaço para crescer junto com as
              pessoas.
            </p>
          </div>
          <div className="feature-grid">
            {features.map(
              ({ icon: Icon, title, copy, status, tone }, index) => (
                <article
                  className={`feature-card feature-card--${index + 1}`}
                  key={title}
                >
                  <div className="feature-card-top">
                    <span className="feature-icon">
                      <Icon size={20} />
                    </span>
                    <Badge tone={tone}>{status}</Badge>
                  </div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                  <span className="feature-index">0{index + 1}</span>
                </article>
              ),
            )}
          </div>
        </Section>
        <section className="screen-showcase" id="transmissao">
          <Container size="wide" gutter={0} className="screen-showcase-inner">
            <div className="screen-showcase-copy">
              <Badge tone="success" icon={<MonitorUp size={13} />}>
                Beta · transmissão P2P
              </Badge>
              <h2>
                Mais do que mostrar.
                <br />
                <span>Compartilhe o momento.</span>
              </h2>
              <p>
                Compartilhe uma janela ou a tela inteira com quem está na sala,
                ajuste a qualidade e recupere o controle com um clique. O modo
                P2P funciona melhor em salas pequenas; algumas redes exigem
                TURN.
              </p>
              <Button
                variant="secondary"
                onClick={() => start("register")}
                trailing={<ArrowUpRight size={16} />}
              >
                Acompanhe a comunidade
              </Button>
            </div>
            <div
              className="screen-demo"
              aria-label="Ilustração da experiência de compartilhamento de tela"
            >
              <div className="demo-window">
                <div className="demo-toolbar">
                  <span />
                  <span />
                  <span />
                  <small>Vorelio · espaço de trabalho</small>
                  <i />
                </div>
                <div className="demo-canvas">
                  <div className="demo-surface-grid" />
                  <div className="demo-canvas-tag">PRÉVIA ILUSTRATIVA</div>
                  <div className="demo-orbit demo-orbit-one" />
                  <div className="demo-orbit demo-orbit-two" />
                  <div className="demo-object demo-object-one" />
                  <div className="demo-object demo-object-two" />
                  <div className="demo-cursor">
                    <ArrowUpRight size={13} />
                    <span>Marina</span>
                  </div>
                  <div className="demo-presence demo-presence-one">
                    <span className="product-avatar product-avatar--mint">
                      M
                    </span>
                    <b>Marina</b>
                  </div>
                  <div className="demo-presence demo-presence-two">
                    <span className="product-avatar product-avatar--violet">
                      L
                    </span>
                    <b>Lucas</b>
                  </div>
                </div>
                <div className="demo-controls">
                  <span className="demo-live">
                    <i /> Prévia de experiência
                  </span>
                  <span className="demo-control-icons">
                    <span aria-label="Tela cheia">
                      <Maximize2 size={14} />
                    </span>
                    <span aria-label="Áudio">
                      <Volume2 size={14} />
                    </span>
                    <span aria-label="Parar">
                      <Square size={12} />
                    </span>
                  </span>
                </div>
              </div>
              <div className="demo-footnote">
                <ShieldCheck size={14} /> Privado por convite <span>·</span>{" "}
                controles sempre visíveis para quem transmite
              </div>
            </div>
          </Container>
        </section>
        <Section
          className="landing-section manifesto-section"
          id="sobre"
          spacing={9}
        >
          <div className="manifesto-mark">
            <img src={BRAND_SYMBOL} alt="" />
          </div>
          <div>
            <Badge tone="success">Nosso jeito de estar junto</Badge>
            <h2>
              Menos ruído.
              <br />
              <span>Mais presença.</span>
            </h2>
            <p>
              Comunidades não são números em uma lista. São conversas que ganham
              sentido quando todo mundo encontra espaço para participar. O
              Vorelio é feito para isso.
            </p>
          </div>
          <div className="manifesto-metrics">
            <div>
              <b>Seu espaço</b>
              <span>canais com propósito</span>
            </div>
            <div>
              <b>Seu ritmo</b>
              <span>conversa sem pressão</span>
            </div>
            <div>
              <b>Sua comunidade</b>
              <span>acesso por convite</span>
            </div>
          </div>
        </Section>
        <Section
          className="landing-section testimonial-section"
          aria-labelledby="testimonial-title"
          spacing={9}
        >
          <div className="section-heading section-heading--compact">
            <Badge tone="neutral">Exemplos ilustrativos</Badge>
            <h2 id="testimonial-title">
              O que uma comunidade
              <br />
              <span>poderia dizer.</span>
            </h2>
            <p>
              Os relatos abaixo são demonstrações de tom e não avaliações reais
              de clientes.
            </p>
          </div>
          <div className="testimonial-grid">
            <article className="testimonial-card">
              <div
                className="testimonial-stars"
                aria-label="Exemplo ilustrativo"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <Star key={index} size={13} fill="currentColor" />
                ))}
              </div>
              <blockquote>
                “Finalmente um lugar onde cada projeto tem a conversa certa, sem
                a gente se perder no caminho.”
              </blockquote>
              <div className="testimonial-author">
                <span className="testimonial-avatar testimonial-avatar--violet">
                  A
                </span>
                <span>
                  <b>Alex, exemplo de comunidade</b>
                  <small>Grupo criativo · relato ilustrativo</small>
                </span>
              </div>
            </article>
            <article className="testimonial-card">
              <div
                className="testimonial-stars"
                aria-label="Exemplo ilustrativo"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <Star key={index} size={13} fill="currentColor" />
                ))}
              </div>
              <blockquote>
                “O espaço parece nosso. Simples de entender, mas com tudo
                organizado quando o grupo cresce.”
              </blockquote>
              <div className="testimonial-author">
                <span className="testimonial-avatar testimonial-avatar--mint">
                  R
                </span>
                <span>
                  <b>Rafa, exemplo de comunidade</b>
                  <small>Clube de leitura · relato ilustrativo</small>
                </span>
              </div>
            </article>
            <article className="testimonial-card">
              <div
                className="testimonial-stars"
                aria-label="Exemplo ilustrativo"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <Star key={index} size={13} fill="currentColor" />
                ))}
              </div>
              <blockquote>
                “É bom poder construir um cantinho digital no ritmo das pessoas,
                sem precisar instalar nada.”
              </blockquote>
              <div className="testimonial-author">
                <span className="testimonial-avatar testimonial-avatar--peach">
                  C
                </span>
                <span>
                  <b>Caio, exemplo de comunidade</b>
                  <small>Equipe independente · relato ilustrativo</small>
                </span>
              </div>
            </article>
          </div>
        </Section>
        <Section className="landing-section faq-section" id="faq" spacing={9}>
          <div className="faq-heading">
            <Badge tone="accent">Perguntas frequentes</Badge>
            <h2>
              Antes de
              <br />
              <span>entrar na conversa.</span>
            </h2>
            <p>O essencial para começar com tranquilidade.</p>
          </div>
          <div className="faq-list">
            {questions.map(({ q, a }) => (
              <details className="faq-item" key={q}>
                <summary>
                  {q}
                  <ChevronDown size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </Section>
        <section className="final-cta">
          <div className="final-cta-glow" />
          <Badge tone="accent">Seu próximo espaço começa aqui</Badge>
          <h2>
            Boas conversas
            <br />
            merecem <span>um lugar próprio.</span>
          </h2>
          <p>
            Crie a comunidade. Convide as pessoas. Veja as ideias encontrarem
            caminho.
          </p>
          <div className="hero-actions">
            <Button
              size="lg"
              onClick={() => start("register")}
              trailing={<ArrowRight size={17} />}
            >
              Criar conta
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => start("login")}
            >
              Já tenho uma conta
            </Button>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="footer-brand">
          <a className="landing-brand" href="#top">
            <img src={BRAND_LOCKUP} alt="Vorelio" />
          </a>
          <p>Um espaço para estar junto — do seu jeito.</p>
        </div>
        <div className="footer-links">
          <div>
            <b>Explore</b>
            <a href="#recursos">Recursos</a>
            <a href="#transmissao">Voz e tela</a>
            <a href="#faq">Perguntas frequentes</a>
          </div>
          <div>
            <b>Comunidade</b>
            <button onClick={() => start("login")}>Entrar</button>
            <button onClick={() => start("register")}>Criar conta</button>
          </div>
          <div>
            <b>Vorelio</b>
            <a href="#sobre">Nossa ideia</a>
            <span>Privacidade por convite</span>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} Vorelio. Feito para estar junto.
          </span>
          <span>Conversas que encontram seu lugar.</span>
        </div>
      </footer>
    </div>
  );
}
