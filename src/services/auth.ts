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
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { requireFirebase } from "../firebase";
import type { Presence, UserProfile } from "../types/models";
import { generatePublicId, isValidPublicId } from "../utils/publicId";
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
  const profileRef = doc(db, "users", user.uid);
  const pendingName = user.email
    ? pendingDisplayNames.get(user.email.trim().toLowerCase())
    : undefined;
  const displayName = profileName(
    pendingName || user.displayName || user.email?.split("@")[0] || "Pessoa",
  );

  return runTransaction(db, async (transaction) => {
    const current = await transaction.get(profileRef);
    const currentData = current.exists() ? current.data() : {};
    const currentId = typeof currentData.publicId === "string" && isValidPublicId(currentData.publicId)
      ? currentData.publicId
      : "";

    if (currentId) {
      const currentIdRef = doc(db, "userIds", currentId);
      const currentMapping = await transaction.get(currentIdRef);
      if (currentMapping.exists() && currentMapping.data().uid === user.uid) {
        return profileFromData(user, currentData, currentId, displayName);
      }
      if (!currentMapping.exists()) {
        transaction.set(currentIdRef, { uid: user.uid, createdAt: serverTimestamp() });
        return profileFromData(user, currentData, currentId, displayName);
      }
      throw new Error("O ID público deste perfil está em conflito. Entre em contato com o suporte.");
    }

    let publicId = "";
    let publicIdRef = doc(db, "userIds", "pending");
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = generatePublicId();
      const candidateRef = doc(db, "userIds", candidate);
      const mapping = await transaction.get(candidateRef);
      if (!mapping.exists()) {
        publicId = candidate;
        publicIdRef = candidateRef;
        break;
      }
    }
    if (!publicId) throw new Error("Não foi possível reservar um ID público. Tente novamente.");

    transaction.set(publicIdRef, { uid: user.uid, createdAt: serverTimestamp() });
    if (current.exists()) {
      transaction.update(profileRef, { publicId, updatedAt: serverTimestamp() });
      return profileFromData(user, { ...currentData, publicId }, publicId, displayName);
    }

    const profile = {
      displayName,
      publicId,
      avatarDataUrl: null,
      status: "online",
      customStatus: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    transaction.set(profileRef, profile);
    return { uid: user.uid, displayName, publicId, avatarDataUrl: null, status: "online", customStatus: "" };
  });
}

function profileFromData(
  user: FirebaseUser,
  data: Record<string, unknown>,
  publicId: string,
  fallbackName: string,
): UserProfile {
  return {
    uid: user.uid,
    displayName: String(data.displayName || fallbackName || "Pessoa"),
    publicId,
    avatarDataUrl: typeof data.avatarDataUrl === "string" ? data.avatarDataUrl : null,
    status: isPresence(data.status) ? data.status : "online",
    customStatus: typeof data.customStatus === "string" ? data.customStatus : "",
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
