import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Check, CircleHelp, Cookie, Eye, EyeOff,
  KeyRound, LogIn, LogOut, Mail, ShieldCheck, Trash2, UserRound, X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { useAuth } from '../contexts/AuthContext';
import { searchCities } from '../lib/api';
import { readConsent, saveConsent, type CookieConsent } from '../lib/consent';
import type { Location, Profile } from '../types';

export type AccountPage = 'Overview' | 'Login' | 'Create account' | 'Forgot password' | 'Profile' | 'Account settings' | 'Privacy settings' | 'Privacy policy' | 'Terms and conditions' | 'Cookie policy';

export function ProfileMenu({
  user, profile, onNavigate, onSignOut, onCookieSettings,
}: {
  user: User | null;
  profile: Profile | null;
  onNavigate: (page: AccountPage) => void;
  onSignOut: () => void;
  onCookieSettings: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  const go = (page: AccountPage) => {
    setOpen(false);
    onNavigate(page);
  };
  const initials = getInitials(profile?.fullName || user?.email || 'Guest');
  const safeAvatar = profile?.avatarUrl && isHttpUrl(profile.avatarUrl) ? profile.avatarUrl : '';
  return <div className="account-menu-root" ref={root}>
    <button className={`top-avatar account-trigger${user ? ' signed-in' : ''}`} onClick={() => setOpen(!open)}
      aria-label={user ? `Account menu for ${profile?.fullName || user.email}` : 'Guest account: sign in or create an account'}
      aria-haspopup="menu" aria-expanded={open}>
      {safeAvatar ? <img src={safeAvatar} alt="" /> : initials}
    </button>
    {open && <div className="account-dropdown" role="menu">
      {user ? <>
        <div className="account-dropdown-head"><div className="dropdown-avatar">{safeAvatar ? <img src={safeAvatar} alt="" /> : initials}</div><div><strong>{profile?.fullName || 'AirCare member'}</strong><span>{user.email}</span></div></div>
        <button role="menuitem" onClick={() => go('Profile')}><UserRound size={15} /> View profile</button>
        <button role="menuitem" onClick={() => go('Profile')}><UserRound size={15} /> Edit profile <span className="menu-trailing">›</span></button>
        <button role="menuitem" onClick={() => go('Account settings')}><KeyRound size={15} /> Account settings</button>
        <button role="menuitem" onClick={() => go('Privacy settings')}><ShieldCheck size={15} /> Privacy settings</button>
        <button role="menuitem" onClick={() => { setOpen(false); onCookieSettings(); }}><Cookie size={15} /> Cookie settings</button>
        <div className="dropdown-divider" />
        <button role="menuitem" onClick={() => { setOpen(false); onSignOut(); }}><LogOut size={15} /> Log out</button>
      </> : <>
        <div className="account-dropdown-head"><div className="dropdown-avatar"><UserRound size={17} /></div><div><strong>Welcome to AirCare</strong><span>Explore AQI as a guest</span></div></div>
        <button role="menuitem" onClick={() => go('Login')}><LogIn size={15} /> Log in</button>
        <button role="menuitem" onClick={() => go('Create account')}><UserRound size={15} /> Create account</button>
      </>}
    </div>}
  </div>;
}

export function AuthPanel({ page, onNavigate, onComplete }: {
  page: Extract<AccountPage, 'Login' | 'Create account' | 'Forgot password'>;
  onNavigate: (page: AccountPage) => void;
  onComplete: () => void;
}) {
  const auth = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    auth.clearError();
    setFormError('');
    setNotice('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (page === 'Forgot password') {
      setBusy(true);
      try {
        await auth.resetPassword(normalizedEmail);
        setNotice('If an account exists for that email, a password reset link has been sent.');
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Could not send a reset link.');
      } finally { setBusy(false); }
      return;
    }
    if (page === 'Create account') {
      if (fullName.trim().length < 2) { setFormError('Enter your full name.'); return; }
      if (!isStrongPassword(password)) { setFormError('Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.'); return; }
      if (password !== confirm) { setFormError('Passwords do not match.'); return; }
      if (!terms) { setFormError('Accept the Terms and Privacy Policy to create an account.'); return; }
    } else if (!password) {
      setFormError('Enter your password.');
      return;
    }
    setBusy(true);
    try {
      if (page === 'Create account') {
        const result = await auth.signUp(fullName, normalizedEmail, password);
        if (result.needsEmailConfirmation) {
          setNotice('Account created. Check your email and follow the verification link to sign in.');
        } else {
          setNotice('Your account is ready.');
          onComplete();
        }
      } else {
        await auth.signIn(normalizedEmail, password);
        onComplete();
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Authentication failed.');
    } finally { setBusy(false); }
  };

  const title = page === 'Create account' ? 'A little more personal.' : page === 'Forgot password' ? 'Let’s get you back in.' : 'Good to see you again.';
  return <section className="auth-page">
    <div className="card auth-card">
      <button className="back-link" onClick={() => onNavigate('Overview' as AccountPage)}><ArrowLeft size={14} /> Back to AirCare</button>
      <div className="auth-brand"><div className="brand-mark" aria-hidden="true"><span /><span /><span /></div><strong>aircare</strong></div>
      <span className="card-overline">{page === 'Create account' ? 'CREATE YOUR ACCOUNT' : page === 'Forgot password' ? 'PASSWORD RESET' : 'WELCOME BACK'}</span>
      <h2>{title}</h2>
      <p className="auth-subtitle">{page === 'Create account' ? 'Save your city and make your air experience your own.' : page === 'Forgot password' ? 'We’ll send a secure reset link if the account exists.' : 'Sign in to pick up where you left off.'}</p>
      {!auth.configured && <div className="notice-banner warning"><CircleHelp size={16} /><span>Supabase is not configured — accounts are disabled. Guest air-quality features still work without an account. To enable login and sign-up, add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your <code>.env.local</code> file locally, or in Vercel → Project Settings → Environment Variables for your deployment. Get these values from your Supabase project → Settings → API.</span></div>}
      <form className="account-form" onSubmit={submit} noValidate>
        {page === 'Create account' && <><label htmlFor="signup-name">Full name</label><input id="signup-name" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" maxLength={120} required placeholder="Your name" /></>}
        <label htmlFor="auth-email">Email address</label>
        <div className="auth-input-icon"><Mail size={16} /><input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} placeholder="you@example.com" /></div>
        {page !== 'Forgot password' && <>
          <label htmlFor="auth-password">Password</label>
          <div className="password-input"><input id="auth-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={page === 'Login' ? 'current-password' : 'new-password'} required maxLength={128} placeholder="At least 8 characters" /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          {page === 'Create account' && <><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type={showPassword ? 'text' : 'password'} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required placeholder="Enter your password again" /></>}
        </>}
        {page === 'Login' && <div className="auth-options"><span className="session-persistence"><ShieldCheck size={13} /> Secure session stays signed in until logout</span><button type="button" className="inline-link" onClick={() => onNavigate('Forgot password')}>Forgot password?</button></div>}
        {page === 'Create account' && <label className="check-option terms-check"><input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} /><span className="custom-check"><Check size={12} /></span><span>I agree to the <button type="button" className="inline-link" onClick={() => onNavigate('Terms and conditions')}>Terms</button> and <button type="button" className="inline-link" onClick={() => onNavigate('Privacy policy')}>Privacy Policy</button>.</span></label>}
        {(formError || auth.error) && <p className="account-error" role="alert">{formError || auth.error}</p>}
        {notice && <p className="account-success" role="status">{notice}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={busy || !auth.configured}>{busy ? <span className="small-spinner" /> : page === 'Create account' ? <UserRound size={15} /> : page === 'Forgot password' ? <Mail size={15} /> : <LogIn size={15} />}{busy ? 'Please wait…' : page === 'Create account' ? 'Create account' : page === 'Forgot password' ? 'Send reset link' : 'Log in'}</button>
      </form>
      <div className="auth-switch">{page === 'Create account' ? <>Already have an account? <button onClick={() => onNavigate('Login')}>Log in</button></> : page === 'Forgot password' ? <>Remembered it? <button onClick={() => onNavigate('Login')}>Back to log in</button></> : <>New to AirCare? <button onClick={() => onNavigate('Create account')}>Create an account</button></>}</div>
      <p className="auth-session-note"><ShieldCheck size={13} /> Supabase secures your password; AirCare never stores it.</p>
    </div>
    <div className="auth-guest-note"><WindText /> Air quality stays open to everyone. No account needed to explore.</div>
  </section>;
}

export function ProfilePage({ profile, onSave, onRetry }: {
  profile: Profile | null;
  onSave: (values: Partial<Profile>) => Promise<void>;
  onRetry?: () => Promise<void>;
}) {
  const [values, setValues] = useState<Partial<Profile>>({});
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<Location[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (profile) {
      setValues({ ...profile });
      setCityQuery(
        profile.preferredCity
          ? (profile.preferredCityCountry ? `${profile.preferredCity}, ${profile.preferredCityCountry}` : profile.preferredCity)
          : '',
      );
    }
  }, [profile]);
  if (!profile) {
    return <section className="card profile-card">
      <div className="card-overline">YOUR AIRCARE ACCOUNT</div>
      <h3>Profile unavailable</h3>
      <p className="form-intro">Your profile record could not be loaded yet. Confirm the database migration is applied and try refreshing.</p>
      {onRetry && <button type="button" className="secondary-button" onClick={() => { void onRetry(); }}>Retry loading profile</button>}
    </section>;
  }
  const setField = (key: keyof Profile, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const searchPreferredCity = async () => {
    if (cityQuery.trim().length < 2) {
      setError('Enter at least two characters to find a preferred city.');
      return;
    }
    setSearchingCity(true);
    setError('');
    try {
      const results = await searchCities(cityQuery);
      setCityResults(results);
      if (!results.length) setError('No matching cities found. Try a nearby city name.');
    } catch (cityError) {
      setError(cityError instanceof Error ? cityError.message : 'City lookup failed.');
    } finally {
      setSearchingCity(false);
    }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const fullName = values.fullName?.trim() ?? '';
    if (fullName.length < 2) { setError('Full name must be at least 2 characters.'); return; }
    if (values.avatarUrl && !isHttpUrl(values.avatarUrl)) { setError('Profile picture must be a valid HTTPS or HTTP URL.'); return; }
    const savedCityLabel = values.preferredCity
      ? `${values.preferredCity}${values.preferredCityCountry ? `, ${values.preferredCityCountry}` : ''}`
      : '';
    if (cityQuery.trim() && cityQuery.trim() !== savedCityLabel) {
      setError('Choose a city from the search results so its monitoring coordinates are saved correctly.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...values,
        fullName,
        preferredCity: cityQuery.trim() ? values.preferredCity : '',
        preferredCityCountry: cityQuery.trim() ? values.preferredCityCountry : '',
        preferredCityLatitude: cityQuery.trim() ? values.preferredCityLatitude : null,
        preferredCityLongitude: cityQuery.trim() ? values.preferredCityLongitude : null,
      });
      setMessage('Your profile has been updated.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your profile.');
    } finally { setBusy(false); }
  };
  const safeAvatar = profile.avatarUrl && isHttpUrl(profile.avatarUrl) ? profile.avatarUrl : '';
  return <section className="card profile-card">
    <div className="section-card-heading"><div><div className="card-overline">YOUR AIRCARE ACCOUNT</div><h3>Profile information</h3></div><div className="profile-large-avatar">{safeAvatar ? <img src={safeAvatar} alt="Profile" /> : getInitials(profile.fullName || profile.email || '')}</div></div>
    <p className="form-intro">Your email is managed by Supabase Authentication and is read-only here.</p>
    <form className="profile-form" onSubmit={save}>
      <label htmlFor="profile-name">Full name</label><input id="profile-name" value={values.fullName ?? ''} maxLength={120} required onChange={(event) => setField('fullName', event.target.value)} autoComplete="name" />
      <label htmlFor="profile-email">Email address <span className="optional">managed by authentication</span></label><input id="profile-email" value={profile.email ?? ''} readOnly aria-readonly="true" />
      <div className="form-two-col"><div><label htmlFor="profile-phone">Phone number <span className="optional">optional</span></label><input id="profile-phone" value={values.phoneNumber ?? ''} maxLength={40} onChange={(event) => setField('phoneNumber', event.target.value)} autoComplete="tel" /></div><div><label htmlFor="profile-avatar">Profile picture URL <span className="optional">optional</span></label><input id="profile-avatar" value={values.avatarUrl ?? ''} maxLength={2048} onChange={(event) => setField('avatarUrl', event.target.value)} placeholder="https://" /></div></div>
      <div className="form-two-col"><div><label htmlFor="profile-city">City</label><input id="profile-city" value={values.city ?? ''} maxLength={120} onChange={(event) => setField('city', event.target.value)} /></div><div><label htmlFor="profile-state">State / region</label><input id="profile-state" value={values.state ?? ''} maxLength={120} onChange={(event) => setField('state', event.target.value)} /></div></div>
      <div className="form-two-col"><div><label htmlFor="profile-country">Country</label><input id="profile-country" value={values.country ?? ''} maxLength={120} onChange={(event) => setField('country', event.target.value)} /></div><div><label htmlFor="profile-postal">Postal code <span className="optional">optional</span></label><input id="profile-postal" value={values.postalCode ?? ''} maxLength={24} onChange={(event) => setField('postalCode', event.target.value)} autoComplete="postal-code" /></div></div>
      <label htmlFor="preferred-city">Preferred air-quality city</label><div className="city-preference-field"><input id="preferred-city" value={cityQuery} maxLength={120} onChange={(event) => setCityQuery(event.target.value)} placeholder="Search a city" /><button type="button" className="location-btn" onClick={searchPreferredCity} disabled={searchingCity}>{searchingCity ? 'Finding…' : 'Find city'}</button></div>
      {cityResults.length > 0 && <div className="preferred-city-options">{cityResults.map((city) => <button key={`${city.name}-${city.latitude}`} type="button" onClick={() => { setCityQuery(city.country ? `${city.name}, ${city.country}` : city.name); setValues((current) => ({ ...current, preferredCity: city.name, preferredCityCountry: city.country ?? '', preferredCityLatitude: city.latitude, preferredCityLongitude: city.longitude })); setCityResults([]); }}>{city.name}<small>{city.country}</small></button>)}</div>}
      <div className="form-two-col"><div><label htmlFor="profile-language">Preferred language</label><select id="profile-language" value={values.preferredLanguage ?? 'en'} onChange={(event) => setField('preferredLanguage', event.target.value)}><option value="en">English</option><option value="hi">Hindi</option><option value="bn">Bengali</option><option value="ta">Tamil</option></select></div><div><label htmlFor="profile-aqi">AQI standard</label><select id="profile-aqi" value={values.preferredAqiStandard ?? 'CPCB'} onChange={(event) => setField('preferredAqiStandard', event.target.value)}><option value="CPCB">CPCB-style (India)</option></select></div></div>
      <p className="preference-note">Language is saved to your profile; this AirCare version currently displays English. AQI calculations are CPCB-style model estimates.</p>
      {(error) && <p className="account-error" role="alert">{error}</p>}{message && <p className="account-success" role="status">{message}</p>}
      <button className="primary-button" disabled={busy}>{busy ? <span className="small-spinner" /> : <Check size={15} />}{busy ? 'Saving…' : 'Save profile'}</button>
    </form>
  </section>;
}

export function AccountSettings({ user, onNavigate, onChangePassword, onResetPassword, onDelete }: {
  user: User;
  onNavigate: (page: AccountPage) => void;
  onChangePassword: (password: string) => Promise<void>;
  onResetPassword: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');
  const updatePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice('');
    if (!isStrongPassword(newPassword)) { setError('Use at least 8 characters with uppercase, lowercase, and a number.'); return; }
    if (newPassword !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try { await onChangePassword(newPassword); setNotice('Password updated securely.'); setNewPassword(''); setConfirm(''); }
    catch (changeError) { setError(changeError instanceof Error ? changeError.message : 'Password update failed.'); }
    finally { setBusy(false); }
  };
  const reset = async () => {
    setBusy(true); setError(''); setNotice('');
    try { await onResetPassword(); setNotice('Password reset instructions have been sent if the account is eligible.'); }
    catch (resetError) { setError(resetError instanceof Error ? resetError.message : 'Could not send reset email.'); }
    finally { setBusy(false); }
  };
  const removeAccount = async () => {
    if (confirmDelete !== 'DELETE') { setError('Type DELETE to confirm account deletion.'); return; }
    setBusy(true); setError('');
    try { await onDelete(); }
    catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Account deletion failed.'); setBusy(false); }
  };
  return <div className="settings-layout">
    <section className="card settings-card"><div className="card-overline">SECURITY</div><h3>Account settings</h3>
      <div className="settings-info"><Mail size={16} /><div><strong>Email verification</strong><span>{user.email_confirmed_at ? `Verified ${new Date(user.email_confirmed_at).toLocaleDateString()}` : 'Not verified yet. Check your inbox for a verification link.'}</span></div><span className={`verification-state${user.email_confirmed_at ? ' verified' : ''}`}>{user.email_confirmed_at ? 'Verified' : 'Pending'}</span></div>
      {!user.email_confirmed_at && <p className="preference-note">Use the latest verification email sent during sign-up. If it expired, request a new link through support or sign-up again.</p>}
      <form className="account-form settings-password-form" onSubmit={updatePassword}><h4><KeyRound size={15} /> Change password</h4><label htmlFor="new-password">New password</label><div className="password-input"><input id="new-password" type={reveal ? 'text' : 'password'} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" maxLength={128} placeholder="At least 8 characters" /><button type="button" aria-label={reveal ? 'Hide password' : 'Show password'} onClick={() => setReveal(!reveal)}>{reveal ? <EyeOff size={15} /> : <Eye size={15} />}</button></div><label htmlFor="new-password-confirm">Confirm new password</label><input id="new-password-confirm" type={reveal ? 'text' : 'password'} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" maxLength={128} /><div className="settings-actions"><button type="submit" className="primary-button" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button><button type="button" className="secondary-button" onClick={reset} disabled={busy}>Send reset email</button></div></form>
      {error && <p className="account-error" role="alert">{error}</p>}{notice && <p className="account-success" role="status">{notice}</p>}
      <button className="settings-row-button" onClick={() => onNavigate('Profile')}><UserRound size={16} /><span><strong>Update profile</strong><small>Personal details and preferred city</small></span><ArrowUpRight size={15} /></button>
      <button className="settings-row-button" onClick={() => onNavigate('Privacy settings')}><ShieldCheck size={16} /><span><strong>Privacy settings</strong><small>Review information and data controls</small></span><ArrowUpRight size={15} /></button>
      <button className="settings-row-button" onClick={() => onNavigate('Privacy settings')}><Cookie size={16} /><span><strong>Cookie preferences</strong><small>Change optional storage consent</small></span><ArrowUpRight size={15} /></button>
      <div className="delete-account-section"><div><Trash2 size={16} /><strong>Delete account</strong></div><p>Deletion removes your Supabase Auth account, profile, and account-linked private reports. This cannot be undone.</p>{!deleteOpen ? <button className="danger-button" onClick={() => setDeleteOpen(true)}>Delete my account</button> : <div className="delete-confirm"><label htmlFor="delete-confirm">Type DELETE to confirm</label><input id="delete-confirm" value={confirmDelete} onChange={(event) => setConfirmDelete(event.target.value)} autoComplete="off" /><div><button className="danger-button" disabled={busy || confirmDelete !== 'DELETE'} onClick={removeAccount}>{busy ? 'Deleting…' : 'Permanently delete account'}</button><button className="secondary-button" onClick={() => { setDeleteOpen(false); setConfirmDelete(''); }}>Cancel</button></div></div>}</div>
    </section>
  </div>;
}

export function PrivacySettings({ onCookieSettings }: { onCookieSettings: () => void }) {
  const consent = readConsent();
  return <section className="card settings-card privacy-settings-card">
    <div className="card-overline">YOUR DATA, YOUR CHOICES</div><h3>Privacy settings</h3>
    <p className="form-intro">AirCare keeps account records separate from optional browser preferences. Guests can explore AQI without signing in.</p>
    <div className="settings-info"><Cookie size={16} /><div><strong>Browser storage</strong><span>Consent: {consent ? `saved ${new Date(consent.decidedAt).toLocaleString()}` : 'not chosen yet'}. Essential authentication storage remains on while signed in.</span></div></div>
    <div className="settings-info"><UserRound size={16} /><div><strong>Account data</strong><span>Your profile and signed-in pollution reports are stored in Supabase and protected by account-scoped RLS.</span></div></div>
    <div className="settings-info"><CircleHelp size={16} /><div><strong>Location and assistant</strong><span>Selected coordinates are sent to Open-Meteo for data. Gemini receives only the question and relevant selected context when configured.</span></div></div>
    <div className="settings-actions"><button className="primary-button" onClick={onCookieSettings}><Cookie size={14} /> Cookie settings</button></div>
    <p className="preference-note">You can edit your profile or request account deletion in Account settings. Clearing browser storage removes guest reports and any saved consent choice.</p>
  </section>;
}

export function PolicyPage({ page }: { page: Extract<AccountPage, 'Privacy policy' | 'Terms and conditions' | 'Cookie policy'> }) {
  const content = page === 'Privacy policy' ? privacyContent : page === 'Terms and conditions' ? termsContent : cookieContent;
  return <article className="card policy-card"><div className="card-overline">A CLEARER PICTURE</div><h2>{page}</h2><p className="policy-updated">Plain-language information · Last updated November 2026</p>{content.map(([heading, body]) => <section key={heading}><h3>{heading}</h3><p>{body}</p></section>)}<p className="policy-note">This page is informational and is not legal advice or a claim of regulatory compliance. Review it for your actual service, jurisdiction, and deployment before launch.</p></article>;
}

export function CookieControls({ settingsOpen, onClose, onConsentChanged }: {
  settingsOpen: boolean; onClose: () => void; onConsentChanged: () => void;
}) {
  const [consent, setConsent] = useState<CookieConsent | null>(() => readConsent());
  const [settings, setSettings] = useState(settingsOpen);
  const [functional, setFunctional] = useState(consent?.functional ?? false);
  const [error, setError] = useState('');
  useEffect(() => { if (settingsOpen) { setSettings(true); setFunctional(consent?.functional ?? false); } }, [settingsOpen, consent?.functional]);
  useEffect(() => {
    if (!settings) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setSettings(false); onClose(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [settings, onClose]);
  const choose = (includeFunctional: boolean) => {
    try {
      const saved = saveConsent(includeFunctional);
      setConsent(saved); setSettings(false); setError(''); onConsentChanged(); onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your choice.');
    }
  };
  return <>
    {!consent && !settings && <section className="cookie-banner" aria-label="Cookie and storage preferences"><div className="cookie-banner-icon"><Cookie size={19} /></div><div className="cookie-banner-copy"><strong>Your privacy, your call.</strong><p>AirCare uses essential browser storage for sign-in and optional storage for preferences. No analytics are currently enabled. <button onClick={() => setSettings(true)}>Learn more</button></p></div><div className="cookie-banner-actions"><button className="secondary-button" onClick={() => choose(false)}>Reject optional</button><button className="secondary-button" onClick={() => { setSettings(true); setFunctional(false); }}>Cookie settings</button><button className="primary-button" onClick={() => choose(true)}>Accept all</button></div></section>}
    {settings && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSettings(false); onClose(); } }}><section className="card cookie-modal" role="dialog" aria-modal="true" aria-labelledby="cookie-title"><div className="modal-heading"><div><span className="card-overline">PRIVACY CONTROLS</span><h2 id="cookie-title">Cookie & storage settings</h2></div><button className="icon-btn" onClick={() => { setSettings(false); onClose(); }} aria-label="Close cookie settings"><X size={18} /></button></div><p>AirCare does not currently run analytics. Supabase sign-in uses essential browser storage to maintain your secure session. Optional functional storage remembers preferences on this device.</p>
        <ConsentRow title="Essential" description="Authentication session and basic app security. Always on." checked disabled />
        <ConsentRow title="Functional" description="Remember your selected city and theme in this browser." checked={functional} onChange={setFunctional} />
        <ConsentRow title="Analytics" description="No analytics provider is installed. Analytics storage is unavailable and remains off." checked={false} disabled />
        <p className="cookie-storage-note">Consent choices and functional preferences are stored in browser localStorage, not a cookie. Your account profile and private reports are stored in Supabase when signed in. Browser storage can be cleared in browser settings.</p>
        {error && <p className="account-error" role="alert">{error}</p>}
        <div className="cookie-modal-actions"><button className="secondary-button" onClick={() => choose(false)}>Reject optional</button><button className="primary-button" onClick={() => choose(functional)}>Save choices</button></div>
      </section></div>}
  </>;
}

function ConsentRow({ title, description, checked, onChange, disabled = false }: {
  title: string; description: string; checked: boolean; onChange?: (checked: boolean) => void; disabled?: boolean;
}) {
  return <label className="consent-row"><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} /></label>;
}

function getInitials(value: string) {
  return value.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'G';
}

function isStrongPassword(value: string) {
  return value.length >= 8 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value);
}

function isHttpUrl(value: string) {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch { return false; }
}

function WindText() {
  return <span className="guest-air-mark" aria-hidden="true">✦</span>;
}

const privacyContent: Array<[string, string]> = [
  ['Information we collect', 'If you create an account, Supabase Authentication processes your email and password securely; AirCare does not store passwords. Your optional profile may include name, contact details, location preferences, language, AQI preference, and activity preferences. Private observations you submit while signed in are associated with your account.'],
  ['Why we use it', 'Account data supports sign-in, profile editing, preferred-city monitoring, personalized planning, and private report history. Location coordinates are sent to Open-Meteo when you choose a city or use your location so it can return air and weather data. The Gemini assistant receives only your question and relevant selected context.'],
  ['How information is stored', 'Authentication and profile data are handled by your configured Supabase project. Row Level Security limits profiles and private reports to their owner. Functional preferences and cookie-consent choices may be stored in this browser only when allowed. Guest reports remain in local browser storage.'],
  ['Cookies, browser storage, and analytics', 'The current app uses localStorage (browser storage), not analytics cookies, to remember consent and optionally city/theme preferences. Supabase Auth uses essential browser storage for a persistent session. AirCare currently has no analytics tool enabled. See Cookie Policy for choices.'],
  ['Your choices and account deletion', 'You can edit your profile or delete your account in Account settings. Deletion removes the Supabase Auth identity and, through database foreign-key cascades, its profile and account-linked private reports. Guest local reports are stored on your device and can be removed by clearing AirCare browser storage. Contact the operator of the Supabase project for help or questions.'],
  ['Third-party services', 'AirCare uses Supabase for authentication/database, Open-Meteo for environmental data, OpenStreetMap for maps, and optionally Google Gemini for AI responses. Those providers process requests under their own terms and privacy notices. No analytics provider is currently configured.'],
];

const termsContent: Array<[string, string]> = [
  ['Using AirCare', 'You may explore available air-quality information as a guest. Accounts are optional and are used for profile, preference, and private-report features. Keep account credentials private and provide accurate information when submitting observations.'],
  ['Data accuracy and limitations', 'AirCare displays Open-Meteo CAMS model-based estimates and forecasts, not official CPCB monitoring-station observations. Estimates may be incomplete, delayed, or different from street-level conditions. Forecasts are uncertain and can change.'],
  ['AI assistant', 'AI responses are generated from limited selected context, may be incomplete or incorrect, and are not a substitute for official advisories or professional guidance. Do not rely on AI for emergency decisions.'],
  ['No medical diagnosis', 'AirCare provides general environmental information only. It does not diagnose, treat, or prevent disease and does not provide individualized medical advice. Follow public-health guidance and consult a qualified health professional.'],
  ['Your responsibilities and service availability', 'Do not submit private information about others or use the service unlawfully. External data sources, connectivity, or service configuration may affect availability. The app is provided without a guarantee of uninterrupted service or data accuracy, to the extent allowed by applicable law.'],
  ['Liability', 'To the extent permitted by applicable law, AirCare and its operators are not responsible for decisions made solely on model estimates, forecasts, or AI output. These terms should be reviewed for the jurisdiction and deployment before the service is launched.'],
];

const cookieContent: Array<[string, string]> = [
  ['Essential storage', 'Required for Supabase authentication sessions and core security. It cannot be disabled while using signed-in features. Authentication storage is managed by Supabase in the browser.'],
  ['Functional storage', 'Optional localStorage on this device can remember your selected city and theme. Rejecting it does not prevent guest AQI viewing or sign-in. Account profile preferences are database records, not cookies.'],
  ['Analytics storage', 'AirCare currently has no analytics provider installed and does not enable analytics storage. The preference remains off; enabling it in settings does not load analytics until a provider is separately configured.'],
  ['Consent and changing your choice', 'Your choice and timestamp are stored in localStorage. Use Cookie settings in the footer or profile menu to review or change optional preferences. Browser settings can also clear local storage, which clears the saved choice.'],
  ['Storage is not all cookies', 'A cookie is a browser mechanism sent with web requests. localStorage is browser-only storage and is not sent automatically. Supabase stores account profiles and private reports in its configured database. These are distinct types of storage.'],
];
