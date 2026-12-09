import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Moon, Sun } from "lucide-react";
import { BrandLockup } from "../components/Brand";
import { ServerIcon } from "../components/ServerIcon";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { getInviteByCode, acceptInvite } from "../services/servers";
import { uiCopy } from "../copy";

type InviteInfo = Awaited<ReturnType<typeof getInviteByCode>>;

export function InvitePage({
  code,
  userId,
  onAuth,
  onBack,
  onJoined,
  theme,
  onToggleTheme,
}: {
  code: string;
  userId?: string;
  onAuth: (mode: "login" | "register") => void;
  onBack: () => void;
  onJoined: (serverId: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [invite, setInvite] = useState<InviteInfo>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void getInviteByCode(code)
      .then((value) => {
        if (active) setInvite(value);
      })
      .catch(() => {
        if (active) setError("Não foi possível abrir este convite. Tente novamente.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [code]);

  async function join() {
    if (!invite || !userId || busy) return;
    setBusy(true);
    setError("");
    try {
      await acceptInvite(userId, invite.serverId, invite.code);
      onJoined(invite.serverId);
    } catch (issue) {
      const hasServiceCode = typeof issue === "object" && issue !== null && "code" in issue;
      setError(hasServiceCode
        ? uiCopy.errors.retry
        : issue instanceof Error ? issue.message : uiCopy.errors.retry);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="invite-page">
      <header className="invite-page__nav">
        <button className="invite-page__brand" onClick={onBack} aria-label="Voltar">
          <BrandLockup />
        </button>
        <button className="theme-toggle" onClick={onToggleTheme} aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}>
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </header>
      <section className="invite-page__card" aria-labelledby="invite-page-title">
        {loading ? (
          <div className="invite-page__loading" role="status"><LoaderCircle className="spin" size={20} /> Abrindo convite…</div>
        ) : invite ? (
          <>
            <span className="invite-page__icon"><ServerIcon iconDataUrl={invite.serverIconDataUrl} name={invite.serverName} seed={invite.serverId} size="xl" /></span>
            <Badge tone="accent">Um convite para você</Badge>
            <h1 id="invite-page-title">Entre em {invite.serverName}</h1>
            <p className="invite-page__description">{invite.description || "Conheça a comunidade e participe da conversa."}</p>
            <div className="invite-page__details">
              <span>{invite.useCount} de {invite.maxUses} usos</span>
              <span>Válido até {invite.expiresAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
            </div>
            {error && <p className="invite-page__error" role="alert">{error}</p>}
            {userId ? (
              <Button size="lg" onClick={() => void join()} disabled={busy} leading={busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />} trailing={!busy && <ArrowRight size={16} />}>
                {busy ? "Entrando…" : "Entrar na comunidade"}
              </Button>
            ) : (
              <div className="invite-page__auth-actions">
                <Button size="lg" onClick={() => onAuth("register")} trailing={<ArrowRight size={16} />}>Criar conta e entrar</Button>
                <Button variant="secondary" size="lg" onClick={() => onAuth("login")}>Já tenho uma conta</Button>
              </div>
            )}
          </>
        ) : (
          <>
            <span className="invite-page__icon invite-page__icon--empty"><ArrowRight size={24} /></span>
            <Badge tone="neutral">Convite indisponível</Badge>
            <h1 id="invite-page-title">Este link não está mais ativo.</h1>
            <p className="invite-page__description">Peça à pessoa que convidou você um novo link.</p>
            {error && <p className="invite-page__error" role="alert">{error}</p>}
            <Button variant="secondary" onClick={onBack} leading={<ArrowLeft size={15} />}>Voltar</Button>
          </>
        )}
      </section>
      <footer className="invite-page__footer">Vorelio · boas conversas começam por aqui</footer>
    </main>
  );
}
