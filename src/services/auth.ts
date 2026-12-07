import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { requireFirebase } from "../firebase";
import type { Presence, UserProfile } from "../types/models";
const inFlightProfiles = new Map<string, Promise<UserProfile>>();
const pendingDisplayNames = new Map<string, string>();
function profileName(value: string) {
  const normalized = Array.from(value.trim()).slice(0, 32).join("");
  return normalized.length >= 2 ? normalized : "Pessoa";
}

export function ensureProfile(user: FirebaseUser): Promise<UserProfile> {
  const existing = inFlightProfiles.get(user.uid);
  if (existing) return existing;
  const task = ensureProfileOnce(user);
  inFlightProfiles.set(user.uid, task);
  void task.then(
    () => {
      if (inFlightProfiles.get(user.uid) === task)
        inFlightProfiles.delete(user.uid);
    },
    () => {
      if (inFlightProfiles.get(user.uid) === task)
        inFlightProfiles.delete(user.uid);
    },
  );
  return task;
}
async function ensureProfileOnce(user: FirebaseUser): Promise<UserProfile> {
  const { db } = requireFirebase();
  const reference = doc(db, "users", user.uid);
  const current = await getDoc(reference);
  if (current.exists()) return profileFromData(user, current.data());
  const pendingName = user.email
    ? pendingDisplayNames.get(user.email.trim().toLowerCase())
    : undefined;
  const profile: UserProfile = {
    uid: user.uid,
    displayName: profileName(
      pendingName || user.displayName || user.email?.split("@")[0] || "Pessoa",
    ),
    avatarDataUrl: null,
    status: "online",
    customStatus: "",
  };
  try {
    await setDoc(reference, {
      displayName: profile.displayName,
      avatarDataUrl: null,
      status: "online",
      customStatus: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    const raced = await getDoc(reference).catch(() => null);
    if (raced?.exists()) return profileFromData(user, raced.data());
    throw error;
  }
}
function profileFromData(
  user: FirebaseUser,
  data: Record<string, unknown>,
): UserProfile {
  return {
    uid: user.uid,
    displayName: String(data.displayName || user.displayName || "Pessoa"),
    avatarDataUrl:
      typeof data.avatarDataUrl === "string" ? data.avatarDataUrl : null,
    status: isPresence(data.status) ? data.status : "online",
    customStatus:
      typeof data.customStatus === "string" ? data.customStatus : "",
  };
}
function isPresence(value: unknown): value is Presence {
  return (
    value === "online" ||
    value === "idle" ||
    value === "dnd" ||
    value === "invisible"
  );
}
export async function register(
  email: string,
  password: string,
  displayName: string,
) {
  const { auth } = requireFirebase();
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = profileName(displayName);
  pendingDisplayNames.set(normalizedEmail, normalizedName);
  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password,
    );
    await updateProfile(credential.user, { displayName: normalizedName });
    await ensureProfile(credential.user);
    return credential.user;
  } finally {
    pendingDisplayNames.delete(normalizedEmail);
  }
}
export async function login(email: string, password: string) {
  const { auth } = requireFirebase();
  return (
    await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password)
  ).user;
}
export async function loginWithGoogle() {
  const { auth } = requireFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return (await signInWithPopup(auth, provider)).user;
}
export async function logout() {
  const { auth } = requireFirebase();
  await signOut(auth);
}
export async function saveProfile(
  userId: string,
  changes: {
    displayName?: string;
    avatarDataUrl?: string | null;
    status?: Presence;
    customStatus?: string;
  },
) {
  const { db, auth } = requireFirebase();
  if (auth.currentUser?.uid !== userId)
    throw new Error("Você só pode editar o seu próprio perfil.");
  await updateDoc(doc(db, "users", userId), {
    ...changes,
    updatedAt: serverTimestamp(),
  });
  if (changes.displayName !== undefined)
    await updateProfile(auth.currentUser, { displayName: changes.displayName });
}
