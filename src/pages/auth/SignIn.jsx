
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Icon, { BrandMark } from '../../components/Icon.jsx';
import {
  Button,
  Checkbox,
  Field,
  Input
} from '../../components/ui.jsx';

import { useAuth, ROLE_HOME } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const FEATURES = [
  {
    icon: 'fileText',
    title: 'Report',
    text: 'Submit and track maintenance requests quickly and easily.'
  },
  {
    icon: 'settings',
    title: 'Manage',
    text: 'Assign, schedule, and complete work orders efficiently.'
  },
  {
    icon: 'box',
    title: 'Track',
    text: 'Monitor assets, inventory, and maintenance history.'
  },
  {
    icon: 'bars',
    title: 'Improve',
    text: 'Gain insights with reports and analytics.'
  }
];

const ROLES = [
  {
    role: 'requester',
    icon: 'personSolid',
    title: 'Requesters',
    text: 'Submit and track maintenance requests'
  },
  {
    role: 'manager',
    icon: 'groupSolid',
    title: 'Category Managers',
    text: 'Review, approve and manage assigned requests'
  },
  {
    role: 'technician',
    icon: 'hardhatSolid',
    title: 'Technicians',
    text: 'Complete assigned work orders'
  },
  {
    role: 'admin',
    icon: 'shieldSolid',
    title: 'Administrators',
    text: 'Manage users, settings and system configuration'
  }
];

function getAuthErrorMessage(error) {
  switch (error?.code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Invalid email address or password. Please try again.';

    case 'auth/user-disabled':
      return 'Your account has been disabled. Contact your administrator.';

    case 'auth/too-many-requests':
      return 'Too many failed login attempts. Please try again later.';

    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';

    case 'auth/operation-not-allowed':
      return 'Email and password authentication is not enabled. Contact your administrator.';

    case 'auth/unauthorized-domain':
      return 'This application domain is not authorized for Firebase Authentication.';

    default:
      return error?.message || 'Something went wrong. Please try again.';
  }
}

export default function SignIn() {
  const { signIn, signInWithGoogle, resetPassword, user } = useAuth();

  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  // PB-28: only accounts an administrator created can sign in with Google.
  const onGoogle = async () => {
    if (busy || googleBusy) return;
    setError('');
    setGoogleBusy(true);
    try {
      await signInWithGoogle(remember);
      navigate('/', { replace: true });
    } catch (err) {
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') return;
      setError(err.code === 'auth/operation-not-allowed'
        ? 'Google sign-in is not turned on for this application. Contact your administrator.'
        : err.code === 'auth/popup-blocked'
          ? 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.'
          : getAuthErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const normalizedEmail = email.trim();

const onSubmit = async (e) => {
  e.preventDefault();

  if (busy) return;

  setError('');

  const normalizedEmail = email.trim();

  if (!normalizedEmail || !password) {
    setError('Please enter your email and password.');
    return;
  }

  setBusy(true);

  try {
    const credential = await signIn(
      normalizedEmail,
      password,
      remember
    );

    console.log('Firebase login successful:', credential.user.uid);

    // Authentication succeeded, but the role is stored in Firestore.
    // Let the auth provider load the profile before redirecting.
    navigate('/', { replace: true });

  } catch (err) {
    console.error('Sign-in error:', err.code);
    setError(getAuthErrorMessage(err));

  } finally {
    setBusy(false);
  }
};

  const onReset = async () => {
    if (resetBusy) return;

    setError('');

    if (!normalizedEmail) {
      setError('Enter your email address before requesting a password reset.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setResetBusy(true);

    try {
      await resetPassword(normalizedEmail);

      toast(
        'If an account exists for this email, a password reset message will be sent.'
      );

    } catch (err) {
      console.error('Password reset error:', err.code);

      setError(
        err?.code === 'auth/too-many-requests'
          ? 'Too many requests. Please try again later.'
          : 'Unable to request a password reset. Please try again.'
      );

    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="auth">

      {/* LEFT SIDE */}
      <section className="auth-hero">
        <img
          className="auth-hero-photo"
          src="/images/login-hero.jpg"
          alt="Technician servicing a ceiling air conditioner"
        />

        <div className="auth-hero-tint" />
        <div className="auth-hero-fade" />

        <div className="auth-hero-content">
          <div className="brand">
            <BrandMark size={54} />

            <div className="brand-name">
              Maintenance
              <br />
              System
            </div>
          </div>

          <div className="eyebrow">
            PLAN &nbsp;•&nbsp; TRACK &nbsp;•&nbsp; RESOLVE
          </div>

          <h1 className="hero-title">
            Smarter
            <br />
            Maintenance
            <br />
            Operations
          </h1>

          <p className="hero-sub">
            Streamline maintenance requests, work orders,
            and asset management across your organization.
          </p>

          <div className="feats">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="feat">
                <div className="feat-ic">
                  <Icon
                    name={feature.icon}
                    size={34}
                    strokeWidth={1.7}
                  />
                </div>

                <div>
                  <div className="feat-title">
                    {feature.title}
                  </div>

                  <div className="feat-text">
                    {feature.text}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* RIGHT SIDE */}
      <section className="auth-side">

        <form
          className="auth-form"
          onSubmit={onSubmit}
          noValidate
        >

          <div className="brand">
            <BrandMark
              size={56}
              color="#1D6AF0"
            />

            <div className="brand-name">
              Maintenance
              <br />
              System
            </div>
          </div>

          <h2 className="auth-title">
            {user ? 'Add another account' : 'Sign In'}
          </h2>

          <p className="auth-sub">
            {user
              ? `You're still signed in as ${user.name || user.email}. Sign in with another account to add it — then switch between them from the user menu.`
              : 'Access your account to manage maintenance requests and work orders.'}
          </p>

          {user && (
            <button type="button" className="link" style={{ marginBottom: 8 }} onClick={() => navigate('/')}>
              ← Back to {user.name || 'your account'}
            </button>
          )}

          {/* EMAIL */}
          <Field
            label="Email Address"
            htmlFor="email"
          >
            <Input
              id="email"
              icon="mail"
              type="email"
              autoComplete="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
              disabled={busy}
            />
          </Field>

          {/* PASSWORD */}
          <Field
            label="Password"
            htmlFor="password"
          >
            <Input
              id="password"
              icon="lock"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              disabled={busy}
              iconRight={
                <button
                  type="button"
                  onClick={() => setShowPw((prev) => !prev)}
                  aria-label={
                    showPw ? 'Hide password' : 'Show password'
                  }
                  aria-pressed={showPw}
                  style={{
                    display: 'flex',
                    color: 'var(--text-3)'
                  }}
                >
                  <Icon
                    name={showPw ? 'eye' : 'eyeOff'}
                    size={22}
                  />
                </button>
              }
            />
          </Field>

          {/* REMEMBER ME / RESET PASSWORD */}
          <div className="auth-row">

            <Checkbox
              id="remember"
              checked={remember}
              onChange={setRemember}
              label="Remember me"
            />

            <button
              type="button"
              className="link"
              onClick={onReset}
              disabled={busy || resetBusy}
            >
              {resetBusy
                ? 'Sending...'
                : 'Forgot password?'}
            </button>

          </div>

          {/* ERROR MESSAGE */}
          {error && (
            <div
              className="auth-error"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* SIGN IN BUTTON */}
          <Button
            type="submit"
            size="lg"
            className="btn-signin"
            iconRight="arrowRight"
            disabled={busy || resetBusy}
          >
            {busy
              ? 'Signing in…'
              : 'Sign In'}
          </Button>

          <div className="auth-or" aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-3)', fontSize: 13, margin: '4px 0' }}>
            <span style={{ flex: 1, height: 1, background: 'var(--line)' }} />or<span style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          </div>

          <Button
            type="button"
            size="lg"
            variant="secondary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={onGoogle}
            disabled={busy || resetBusy || googleBusy}
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" style={{ marginRight: 8 }}>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            {googleBusy ? 'Opening Google…' : 'Continue with Google'}
          </Button>

          <p className="auth-foot">
            Don’t have an account?{' '}
            Contact your system administrator.
          </p>

        </form>

        <div className="auth-divider" />

        {/* USER ROLES */}
        <aside className="used">

          <div className="used-title">
            Used by
          </div>

          <div className="used-hint">
            Role-based access is assigned by your administrator.
          </div>

          <div className="roles">

            {ROLES.map((role) => (
              <div
                key={role.role}
                className={`role role-${role.role}`}
              >
                <span className="role-ic">
                  <Icon
                    name={role.icon}
                    size={30}
                  />
                </span>

                <span>
                  <span
                    className="role-title"
                    style={{ display: 'block' }}
                  >
                    {role.title}
                  </span>

                  <span
                    className="role-text"
                    style={{ display: 'block' }}
                  >
                    {role.text}
                  </span>
                </span>
              </div>
            ))}

          </div>
        </aside>

      </section>
    </div>
  );
}
