import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/TextField";
import { login, loginWithGoogle, register } from "../services/auth";
import { BRAND_LOCKUP, BRAND_SYMBOL } from "../utils/assets";

type AuthMode = "login" | "register";
function friendlyAuthError(error: unknown) {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-email": "Confira o formato do e-mail.",
    "auth/email-already-in-use":
      "Este e-mail já possui conta. Entre ou use o Google correspondente.",
    "auth/weak-password": "Use uma senha com pelo menos 8 caracteres.",
    "auth/invalid-credential": "E-mail ou senha não conferem.",
    "auth/user-disabled": "Esta conta está temporariamente desativada.",
    "auth/too-many-requests":
      "Muitas tentativas. Aguarde um pouco antes de tentar novamente.",
    "auth/account-exists-with-different-credential":
      "Este e-mail já usa outro método de acesso. Entre pelo método original.",
    "auth/popup-closed-by-user":
      "A janela do Google foi fechada antes de terminar.",
    "auth/popup-blocked": "Permita a janela do Google e tente novamente.",
    "auth/operation-not-allowed":
      "Habilite este método em Firebase Authentication → Sign-in method.",
    "auth/unauthorized-domain":
      "Adicione o domínio do Vorelio em Firebase Authentication → Authorized domains.",
    "auth/network-request-failed":
      "Sem conexão com o Firebase. Confira sua internet.",
  };
  return code && messages[code]
    ? messages[code]
    : error instanceof Error
      ? error.message
      : "Não foi possível entrar. Tente novamente.";
}
function validateEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
function validatePassword(value: string) {
  return value.length >= 8;
}

export function AuthPage({
  mode,
  onMode,
  onBack,
  configured,
  profileError,
  onRetry,
  theme,
  onToggleTheme,
}: {
  mode: AuthMode;
  onMode: (mode: AuthMode) => void;
  onBack: () => void;
  configured: boolean;
  profileError?: string;
  onRetry?: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const fieldErrors = useMemo(
    () => ({
      name:
        mode === "register" && name.trim().length < 2
          ? "Informe seu nome (ao menos 2 caracteres)."
          : mode === "register" && name.trim().length > 32
            ? "Use até 32 caracteres."
            : "",
      email: !email.trim()
        ? "Informe seu e-mail."
        : !validateEmail(email)
          ? "Digite um e-mail válido."
          : "",
      password: !password
        ? "Digite sua senha."
        : !validatePassword(password)
          ? "Use ao menos 8 caracteres."
          : "",
      confirm:
        mode === "register" && !confirm
          ? "Confirme sua senha."
          : mode === "register" && confirm !== password
            ? "As senhas não coincidem."
            : "",
    }),
    [mode, name, email, password, confirm],
  );
  useEffect(() => {
    if (profileError) setError(profileError);
  }, [profileError]);
  function mark(field: string) {
    setTouched((current) => ({ ...current, [field]: true }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched({ name: true, email: true, password: true, confirm: true });
    setError("");
    if (!configured) {
      setError("O Firebase ainda não está configurado para este site.");
      return;
    }
    if (
      fieldErrors.name ||
      fieldErrors.email ||
      fieldErrors.password ||
      (mode === "register" && fieldErrors.confirm)
    )
      return;
    setBusy(true);
    try {
      if (mode === "register") await register(email, password, name);
      else await login(email, password);
    } catch (issue) {
      setError(friendlyAuthError(issue));
    } finally {
      setBusy(false);
    }
  }
  async function google() {
    if (!configured) {
      setError("O Firebase ainda não está configurado para este site.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await loginWithGoogle();
    } catch (issue) {
      setError(friendlyAuthError(issue));
    } finally {
      setBusy(false);
    }
  }
  const isRegister = mode === "register";
  return (
    <main className="auth-v2">
      <section className="auth-v2__visual">
        <div className="auth-v2__visual-glow" />
        <header className="auth-v2__brand-row">
          <button
            className="auth-back"
            onClick={onBack}
            aria-label="Voltar para a página inicial"
          >
            <ArrowLeft size={17} />
            <span>Início</span>
          </button>
          <button
            className="theme-toggle"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
            }
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>
        <div className="auth-v2__brand">
          <img src={BRAND_SYMBOL} alt="" />
          <span>Vorelio</span>
        </div>
        <div className="auth-v2__story">
          <Badge tone="accent" icon={<span className="status-pulse" />}>
            Seu espaço começa com uma conversa
          </Badge>
          <h1>
            O seu grupo,
            <br />
            <span>em sintonia.</span>
          </h1>
          <p>
            Um lugar próprio para construir comunidade, compartilhar ideias e
            encontrar as pessoas certas.
          </p>
          <div className="auth-v2__points">
            <span>
              <Check size={15} /> Canais com propósito
            </span>
            <span>
              <Check size={15} /> Acesso por convite
            </span>
            <span>
              <Check size={15} /> Conversas em tempo real
            </span>
          </div>
        </div>
        <div className="auth-v2__art" aria-hidden="true">
          <div className="auth-art-orbit auth-art-orbit--one" />
          <div className="auth-art-orbit auth-art-orbit--two" />
          <div className="auth-art-core">
            <img src={BRAND_SYMBOL} alt="" />
          </div>
          <div className="auth-art-spark auth-art-spark--one" />
          <div className="auth-art-spark auth-art-spark--two" />
          <span className="auth-art-caption">
            <ShieldCheck size={14} /> Privado por convite
          </span>
        </div>
        <footer className="auth-v2__footer">
          Vorelio <span>·</span> conversas que encontram seu lugar
        </footer>
      </section>
      <section className="auth-v2__content">
        <div className="auth-v2__content-inner">
          <div className="auth-v2__mobile-brand">
            <img src={BRAND_LOCKUP} alt="Vorelio" />
            <button
              className="theme-toggle"
              onClick={onToggleTheme}
              aria-label={
                theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
              }
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
          <div className="auth-v2__eyebrow">
            {isRegister ? "COMECE POR AQUI" : "BEM-VINDO DE VOLTA"}
          </div>
          <h2>{isRegister ? "Crie sua conta." : "Entre no seu espaço."}</h2>
          <p className="auth-v2__intro">
            {isRegister
              ? "Sua comunidade está a poucos passos."
              : "Continue de onde a conversa parou."}
          </p>
          <div className="auth-tabs" role="tablist" aria-label="Acesso à conta">
            <button
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? "auth-tab--active" : ""}
              onClick={() => {
                onMode("login");
                setError("");
              }}
            >
              Entrar
            </button>
            <button
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? "auth-tab--active" : ""}
              onClick={() => {
                onMode("register");
                setError("");
              }}
            >
              Criar conta
            </button>
          </div>
          {error && (
            <div className="auth-v2__error" role="alert">
              <span>{error}</span>
              {profileError && onRetry && (
                <button type="button" onClick={onRetry}>
                  Tentar novamente
                </button>
              )}
            </div>
          )}
          {!configured && (
            <div className="auth-v2__setup" role="status">
              <LockKeyhole size={16} />
              <span>Conexão Firebase não configurada neste build.</span>
            </div>
          )}
          <form
            className="auth-v2__form"
            onSubmit={(event) => void submit(event)}
            noValidate
          >
            {isRegister && (
              <TextField
                id="display-name"
                label="Seu nome"
                autoComplete="name"
                required
                maxLength={32}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onBlur={() => mark("name")}
                error={touched.name ? fieldErrors.name : ""}
                endAdornment={<UserRound size={16} />}
              />
            )}
            <TextField
              id="email"
              label="E-mail"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => mark("email")}
              error={touched.email ? fieldErrors.email : ""}
              endAdornment={<Mail size={16} />}
              maxLength={254}
            />
            <TextField
              id="password"
              label="Senha"
              type={showPassword ? "text" : "password"}
              autoComplete={isRegister ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onBlur={() => mark("password")}
              error={touched.password ? fieldErrors.password : ""}
              endAdornment={
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
              minLength={8}
            />
            {isRegister && (
              <TextField
                id="confirm-password"
                label="Confirme sua senha"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                onBlur={() => mark("confirm")}
                error={touched.confirm ? fieldErrors.confirm : ""}
                endAdornment={
                  <button
                    className="password-toggle"
                    type="button"
                    onClick={() => setShowConfirm((value) => !value)}
                    aria-label={
                      showConfirm
                        ? "Ocultar confirmação"
                        : "Mostrar confirmação"
                    }
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                minLength={8}
              />
            )}
            <Button
              type="submit"
              size="lg"
              disabled={busy || !configured}
              trailing={
                busy ? (
                  <span className="auth-spinner" />
                ) : (
                  <ArrowRight size={17} />
                )
              }
            >
              {busy ? "Conectando…" : isRegister ? "Criar conta" : "Entrar"}
            </Button>
          </form>
          <div className="auth-or">
            <span />
            ou
            <span />
          </div>
          <Button
            variant="secondary"
            size="lg"
            className="auth-google-button"
            onClick={() => void google()}
            disabled={busy || !configured}
            leading={
              busy ? (
                <span className="auth-spinner" />
              ) : (
                <span className="google-g">G</span>
              )
            }
          >
            {busy ? "Aguarde…" : "Continuar com Google"}
          </Button>
          <p className="auth-v2__fineprint">
            <LockKeyhole size={13} /> Seus dados são protegidos pelo Firebase
            Authentication.
          </p>
          <button className="auth-v2__back-mobile" onClick={onBack}>
            Voltar para a página inicial <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </main>
  );
}
