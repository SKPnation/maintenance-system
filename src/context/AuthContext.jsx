import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  EmailAuthProvider,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  linkWithPopup,
  reauthenticateWithCredential,
  signInWithPopup,
  unlink,
  updatePassword
} from 'firebase/auth';

import {
  doc,
  getDoc,
  onSnapshot
} from 'firebase/firestore';

import {
  activateSession,
  auth,
  configured,
  DEFAULT_SLOT,
  sessionFor
} from '../firebase.js';

const AuthContext = createContext(null);

const VALID_ROLES = [
  'requester',
  'manager',
  'technician',
  'admin'
];

export const ROLE_HOME = {
  requester: '/requester',
  manager: '/manager/queue',
  technician: '/technician/tasks',
  admin: '/admin/users'
};

// ---------------------------------------------------------
// Signed-in accounts remembered in this browser
// ---------------------------------------------------------

const ACCOUNTS_KEY = 'ms.accounts.v1';
const ACTIVE_KEY = 'ms.activeSlot.v1';

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode); switching just won't persist.
  }
}

const sameEmail = (a, b) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const [accounts, setAccounts] = useState(() => readJson(ACCOUNTS_KEY, []));
  const [activeSlot, setActiveSlot] = useState(() => readJson(ACTIVE_KEY, DEFAULT_SLOT));

  const saveAccounts = (update) => {
    setAccounts((previous) => {
      const next = typeof update === 'function' ? update(previous) : update;
      writeJson(ACCOUNTS_KEY, next);
      return next;
    });
  };

  const activate = (slot) => {
    writeJson(ACTIVE_KEY, slot);
    setActiveSlot(slot);
  };

  // Watch the active account's session and load its profile.
  useEffect(() => {
    if (!configured) {
      setAuthError('Firebase is not configured.');
      setLoading(false);
      return;
    }

    const session = activateSession(activeSlot);

    setUser(null);
    setLoading(true);
    setAuthError(null);

    let unsubscribeDoc = () => {};
    let authVersion = 0;

    const unsubscribeAuth = onAuthStateChanged(
      session.auth,
      (firebaseUser) => {
        const version = ++authVersion;

        unsubscribeDoc();
        unsubscribeDoc = () => {};

        if (!firebaseUser) {
          // This slot's session ended (signed out, expired, or never signed in).
          saveAccounts((list) => list.filter((a) => a.slot !== activeSlot));
          const fallback = readJson(ACCOUNTS_KEY, []).find((a) => a.slot !== activeSlot);

          if (fallback) {
            activate(fallback.slot);
            return;
          }

          setUser(null);
          setAuthError(null);
          setLoading(false);
          return;
        }

        setLoading(true);
        setAuthError(null);

        unsubscribeDoc = onSnapshot(
          doc(session.db, 'users', firebaseUser.uid),

          (snapshot) => {
            if (version !== authVersion) return;

            const data = snapshot.data();

            if (!snapshot.exists()) {
              setUser(null);
              setAuthError(
                'Your account profile has not been provisioned. Contact your administrator.'
              );
              setLoading(false);
              return;
            }

            if (data.active !== true) {
              setUser(null);
              setAuthError('Your account is inactive.');
              setLoading(false);
              firebaseSignOut(session.auth).catch(console.error);
              return;
            }

            if (!VALID_ROLES.includes(data.role)) {
              setUser(null);
              setAuthError('Your account has an invalid role.');
              setLoading(false);
              return;
            }

            setUser({
              ...data,
              id: firebaseUser.uid,
              uid: firebaseUser.uid,
              email: firebaseUser.email
            });

            // Remember this account for the switcher.
            saveAccounts((list) => [
              ...list.filter((a) => a.slot !== activeSlot && a.uid !== firebaseUser.uid),
              {
                slot: activeSlot,
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                name: data.name || firebaseUser.email,
                role: data.role
              }
            ]);

            setAuthError(null);
            setLoading(false);
          },

          (error) => {
            if (version !== authVersion) return;

            console.error(
              'Firestore user profile error:',
              error.code,
              error.message
            );

            setUser(null);
            setAuthError(
              'Unable to load your account profile.'
            );
            setLoading(false);
          }
        );
      },

      (error) => {
        console.error('Firebase auth observer:', error);
        setAuthError('Unable to verify authentication.');
        setLoading(false);
      }
    );

    return () => {
      authVersion++;
      unsubscribeAuth();
      unsubscribeDoc();
    };
  }, [activeSlot]);

  // Sign in to an account. An account already signed in here is just switched to;
  // a new one gets its own session so the current one stays signed in.
  async function signIn(email, password, remember = true) {
    if (!configured) {
      throw new Error('Firebase is not configured.');
    }

    const existing = accounts.find((a) => sameEmail(a.email, email));

    if (existing && sessionFor(existing.slot).auth.currentUser) {
      activate(existing.slot);
      return { user: { uid: existing.uid } };
    }

    const slot = existing?.slot ||
      (auth.currentUser ? `account-${Date.now()}` : activeSlot);
    const session = sessionFor(slot);

    await setPersistence(
      session.auth,
      remember
        ? browserLocalPersistence
        : browserSessionPersistence
    );

    const credential = await signInWithEmailAndPassword(
      session.auth,
      email.trim(),
      password
    );

    activate(slot);

    return credential;
  }

  // PB-28: Google sign-in only opens accounts an administrator created. A Google
  // account with no approved profile is removed again and signed out, so it
  // never gets a role.
  async function signInWithGoogle(remember = true) {
    if (!configured) {
      throw new Error('Firebase is not configured.');
    }

    const slot = auth.currentUser ? `account-${Date.now()}` : activeSlot;
    const session = sessionFor(slot);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    await setPersistence(session.auth, remember ? browserLocalPersistence : browserSessionPersistence);

    let result;
    try {
      result = await signInWithPopup(session.auth, provider);
    } catch (error) {
      if (error.code === 'auth/account-exists-with-different-credential') {
        throw Object.assign(new Error('This email already signs in with a password. Sign in with your password, then connect Google under Settings.'), { code: error.code });
      }
      throw error;
    }

    const profile = await getDoc(doc(session.db, 'users', result.user.uid)).catch(() => null);

    if (!profile || !profile.exists() || profile.get('active') !== true) {
      if (getAdditionalUserInfo(result)?.isNewUser) {
        await result.user.delete().catch(console.error);
      }
      await firebaseSignOut(session.auth).catch(console.error);
      throw Object.assign(
        new Error(profile?.exists() ? 'Your account is inactive.' : `${result.user.email} doesn't have an approved account. Ask your administrator to create one for this email.`),
        { code: 'app/not-provisioned' }
      );
    }

    activate(slot);
    return result;
  }

  // PB-34: sign-in methods for the signed-in account.
  const currentAuthUser = () => sessionFor(activeSlot).auth.currentUser;

  function signInMethods() {
    return (currentAuthUser()?.providerData || []).map((p) => p.providerId);
  }

  async function linkGoogle() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await linkWithPopup(currentAuthUser(), provider);
    return result.user.providerData.map((p) => p.providerId);
  }

  async function unlinkGoogle() {
    const authUser = currentAuthUser();
    if (signInMethods().length < 2) throw new Error('Add a password first so you can still sign in.');
    const updated = await unlink(authUser, 'google.com');
    return updated.providerData.map((p) => p.providerId);
  }

  async function changePassword(currentPassword, newPassword) {
    const authUser = currentAuthUser();
    if (!authUser?.email) throw new Error('Sign in again first.');
    await reauthenticateWithCredential(authUser, EmailAuthProvider.credential(authUser.email, currentPassword));
    await updatePassword(authUser, newPassword);
  }

  function switchAccount(slot) {
    if (slot !== activeSlot) activate(slot);
  }

  // Sign out of the current account only; switch to another signed-in one if any.
  async function signOut() {
    const current = activeSlot;
    const next = accounts.find((a) => a.slot !== current);

    saveAccounts((list) => list.filter((a) => a.slot !== current));
    await firebaseSignOut(sessionFor(current).auth);

    if (next) activate(next.slot);
  }

  async function signOutAll() {
    const slots = new Set([activeSlot, ...accounts.map((a) => a.slot)]);
    saveAccounts([]);
    await Promise.all([...slots].map((slot) => firebaseSignOut(sessionFor(slot).auth).catch(console.error)));
    activate(DEFAULT_SLOT);
  }

  async function resetPassword(email) {
    await sendPasswordResetEmail(
      auth,
      email.trim()
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        accounts,
        activeSlot,
        signIn,
        signInWithGoogle,
        signInMethods,
        linkGoogle,
        unlinkGoogle,
        changePassword,
        switchAccount,
        signOut,
        signOutAll,
        resetPassword
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
