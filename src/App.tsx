import { useEffect, useState } from "react";
import { BrandSymbol } from "./components/Brand";
import { CircleHelp } from "lucide-react";
import { AuthPage } from "./pages/AuthPage";
import { InvitePage } from "./pages/InvitePage";
import { LandingPage } from "./pages/LandingPage";
import { Workspace } from "./components/Workspace";
import { useAuth } from "./hooks/useAuth";
import { usePresence } from "./hooks/usePresence";
import { logout, saveProfile } from "./services/auth";
import type { Presence } from "./types/models";
import { inviteCodeFromPath, workspacePathForServer } from "./utils/inviteRoute";
type View = "landing" | "login" | "register";
type Theme = "dark" | "light";
function initialTheme(): Theme {
  try {
    return localStorage.getItem("vorelio-theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}
export default function App() {
  const {
    user,
    profile,
    setProfile,
    loading,
    profileError,
    configured,
    retryProfile,
  } = useAuth();
  const [globalError, setGlobalError] = useState("");
  const [view, setView] = useState<View>("landing");
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const inviteCode = inviteCodeFromPath(pathname);
  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);
  function leaveInvite() {
    window.history.replaceState(null, "", import.meta.env.BASE_URL);
    setPathname(window.location.pathname);
    setView("landing");
  }
  function finishInvite(serverId: string) {
    window.history.replaceState(null, "", workspacePathForServer(serverId));
    setPathname(window.location.pathname);
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0C1320" : "#F4F7FB");
    try {
      localStorage.setItem("vorelio-theme", theme);
    } catch {
      /* Preference remains in memory. */
    }
  }, [theme]);
  const toggleTheme = () =>
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  const livePresence = usePresence(user?.uid, profile?.status);
  async function updateProfile(changes: {
    displayName?: string;
    avatarDataUrl?: string | null;
    status?: Presence;
    customStatus?: string;
  }) {
    if (!user || !profile) return;
    try {
      await saveProfile(user.uid, changes);
      setProfile({ ...profile, ...changes });
    } catch (error) {
      setGlobalError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o perfil.",
      );
    }
  }
  async function signOut() {
    try {
      await logout();
      setGlobalError("");
      setView("landing");
    } catch {
      setGlobalError("Não foi possível encerrar a sessão.");
    }
  }
  if (loading)
    return (
      <main className="boot-screen" role="status" aria-live="polite">
        <div className="boot-brand">
          <BrandSymbol size={36} />
          <span>Vorelio</span>
        </div>
        <div className="boot-skeleton">
          <i />
          <i />
          <i />
        </div>
        <p>Conectando seu espaço…</p>
      </main>
    );
  if (!user && inviteCode && view === "landing" && !profileError)
    return <InvitePage code={inviteCode} onAuth={setView} onBack={leaveInvite} onJoined={finishInvite} theme={theme} onToggleTheme={toggleTheme} />;
  if (!user && view === "landing" && !profileError)
    return (
      <LandingPage onAuth={setView} theme={theme} onToggleTheme={toggleTheme} />
    );
  if (!user || !profile)
    return (
      <AuthPage
        mode={view === "register" ? "register" : "login"}
        onMode={setView}
        onBack={() => setView("landing")}
        configured={configured}
        profileError={profileError}
        onRetry={retryProfile}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  if (inviteCode)
    return <InvitePage code={inviteCode} userId={user.uid} onAuth={setView} onBack={leaveInvite} onJoined={finishInvite} theme={theme} onToggleTheme={toggleTheme} />;
  return (
    <>
      <Workspace
        userId={user.uid}
        profile={profile}
        onUpdateProfile={updateProfile}
        onLogout={() => void signOut()}
        profileError={profileError}
        livePresence={livePresence}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      {globalError && (
        <div className="global-alert" role="alert">
          <CircleHelp size={16} />
          {globalError}
          <button onClick={() => setGlobalError("")} aria-label="Fechar aviso">
            ×
          </button>
        </div>
      )}
    </>
  );
}
