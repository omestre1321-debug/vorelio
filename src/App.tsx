import { useEffect, useState } from "react";
import { BRAND_SYMBOL } from "./utils/assets";
import { CircleHelp } from "lucide-react";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { Workspace } from "./components/Workspace";
import { useAuth } from "./hooks/useAuth";
import { usePresence } from "./hooks/usePresence";
import { logout, saveProfile } from "./services/auth";
import type { Presence } from "./types/models";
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
  const [theme, setTheme] = useState<Theme>(initialTheme);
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
          <img src={BRAND_SYMBOL} alt="" />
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
