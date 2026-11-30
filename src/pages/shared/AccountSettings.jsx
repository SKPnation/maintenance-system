import { useEffect, useState } from 'react';
import { Button, Card, Field, Input, PageHeader, Pill } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { configured } from '../../firebase.js';

const ROLE_LABEL = { requester: 'Requester', manager: 'Category Manager', technician: 'Technician', admin: 'Administrator' };

const passwordError = (code, message) => ({
  'auth/wrong-password': 'Your current password is incorrect.',
  'auth/invalid-credential': 'Your current password is incorrect.',
  'auth/weak-password': 'Choose a stronger password (at least 8 characters).',
  'auth/too-many-requests': 'Too many attempts. Try again later.',
  'auth/requires-recent-login': 'Sign out and back in, then try again.',
}[code] || message);

// PB-34: settings for your own account. Role, category, trade and active
// status stay with administrators.
export default function AccountSettings() {
  const { user, signInMethods, linkGoogle, unlinkGoogle, changePassword } = useAuth();
  const { updateMyProfile } = useStore();
  const toast = useToast();

  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [profileError, setProfileError] = useState('');
  const [saving, setSaving] = useState(false);
  const [methods, setMethods] = useState([]);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => { setProfile({ name: user?.name || '', phone: user?.phone || '' }); }, [user?.name, user?.phone]);
  useEffect(() => { if (configured) setMethods(signInMethods()); }, [user?.uid]);

  const hasPassword = methods.includes('password');
  const hasGoogle = methods.includes('google.com');

  const saveProfile = async () => {
    setProfileError('');
    if (!profile.name.trim()) { setProfileError('Enter your name.'); return; }
    setSaving(true);
    try {
      await updateMyProfile({ name: profile.name, phone: profile.phone });
      toast('Profile saved');
    } catch (e) { setProfileError(e.message); } finally { setSaving(false); }
  };

  const savePassword = async () => {
    setPwError('');
    if (pw.next.length < 8) { setPwError('Your new password needs at least 8 characters.'); return; }
    if (pw.next !== pw.confirm) { setPwError("The new passwords don't match."); return; }
    setPwBusy(true);
    try {
      await changePassword(pw.current, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      toast('Password changed');
    } catch (e) { setPwError(passwordError(e.code, e.message)); } finally { setPwBusy(false); }
  };

  const toggleGoogle = async () => {
    setGoogleBusy(true);
    try {
      setMethods(hasGoogle ? await unlinkGoogle() : await linkGoogle());
      toast(hasGoogle ? 'Google sign-in removed' : 'Google connected. You can now use Continue with Google.');
    } catch (e) {
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
      toast(e.code === 'auth/credential-already-in-use' ? 'That Google account is already used by another account.' : e.code === 'auth/operation-not-allowed' ? 'Google sign-in is not turned on for this application.' : e.message, 'error');
    } finally { setGoogleBusy(false); }
  };

  return (
    <div className="page-inner">
      <PageHeader title="Settings" subtitle="Your profile and how you sign in. Your role and permissions are managed by an administrator." />

      <div className="stack gap-16" style={{ maxWidth: 720 }}>
        <Card title="Profile" icon="user">
          <div className="stack gap-12">
            <div className="form-grid-2">
              <Field label="Name" required htmlFor="me-name"><Input id="me-name" maxLength={100} value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} /></Field>
              <Field label="Phone" htmlFor="me-phone" hint="Shown to your manager and administrators."><Input id="me-phone" type="tel" maxLength={30} value={profile.phone} onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} /></Field>
              <Field label="Email" htmlFor="me-email" hint="Ask an administrator to change it."><Input id="me-email" value={user?.email || ''} disabled /></Field>
              <Field label="Role"><div className="row gap-8 wrap" style={{ minHeight: 40, alignItems: 'center' }}><Pill tone="blue" size="sm">{ROLE_LABEL[user?.role] || user?.role}</Pill>{user?.trade && <Pill tone="gray" size="sm">{user.trade}</Pill>}{(user?.additionalTrades || []).map((t) => <Pill key={t} tone="gray" size="sm">{t}</Pill>)}</div></Field>
            </div>
            {profileError && <div className="form-alert" role="alert">{profileError}</div>}
            <div><Button onClick={saveProfile} disabled={saving || !configured}>{saving ? 'Saving…' : 'Save profile'}</Button></div>
          </div>
        </Card>

        <Card title="Sign-in methods" icon="shieldLoc">
          <div className="stack gap-12">
            <div className="row between wrap gap-12" style={{ alignItems: 'center' }}>
              <div><div style={{ fontWeight: 600 }}>Google</div><div className="muted" style={{ fontSize: 13.5 }}>{hasGoogle ? 'Connected. You can use Continue with Google.' : 'Connect your Google account to sign in without a password.'}</div></div>
              <Button variant="secondary" onClick={toggleGoogle} disabled={googleBusy || !configured || (hasGoogle && !hasPassword)} title={hasGoogle && !hasPassword ? 'Google is your only sign-in method' : undefined}>{googleBusy ? 'Working…' : hasGoogle ? 'Disconnect' : 'Connect Google'}</Button>
            </div>
          </div>
        </Card>

        {hasPassword && (
          <Card title="Change password" icon="settings">
            <div className="stack gap-12">
              <Field label="Current password" htmlFor="pw-cur"><Input id="pw-cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} /></Field>
              <div className="form-grid-2">
                <Field label="New password" htmlFor="pw-new" hint="At least 8 characters."><Input id="pw-new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} /></Field>
                <Field label="Confirm new password" htmlFor="pw-conf"><Input id="pw-conf" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} /></Field>
              </div>
              {pwError && <div className="form-alert" role="alert">{pwError}</div>}
              <div><Button onClick={savePassword} disabled={pwBusy || !pw.current}>{pwBusy ? 'Saving…' : 'Change password'}</Button></div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
