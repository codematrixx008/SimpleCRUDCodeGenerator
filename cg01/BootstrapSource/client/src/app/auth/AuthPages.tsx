import { useBrowserPageTitle } from '../layout/workspace/useBrowserPageTitle';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { BsButtonControl, BsCheckboxControl, BsInputControl, BsFieldScope, useBsMessages } from 'my-bs-controls';
import { authWrite, useAuth } from './AuthProvider';
import './auth.css';
import { normalizeApiFailure } from '../../framework/data/api/apiFailure';

export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || /[\x00-\x20]|%5c|%2f|%00/i.test(value) || !/^\/(?:app(?:\/|\?|$)|\?|$)/.test(value) || value.includes('\\')) return '/app';
  return value;
}

export function RequireAccount({ children }: { children: ReactNode }) {
  const { account, status, restore } = useAuth();
  const location = useLocation();
  const text = useBsMessages();
  if (status === 'loading') return <p className="auth-status" role="status">{text('CheckingSession', 'Checking session…')}</p>;
  if (status === 'error') return <div className="auth-status" role="alert">
    <p>{text('SessionCheckFailed', 'Could not check the session.')}</p>
    <BsButtonControl variant="primary" onClick={() => restore()}>{text('Retry', 'Retry')}</BsButtonControl>
  </div>;
  if (!account) return <Navigate replace to="/login" state={{ from: location.pathname + location.search + location.hash }} />;
  return <>{children}</>;
}

export function LoginPage() {
  const { account, status, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const text = useBsMessages();
  const [userCode, setUserCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const state = location.state as { from?: unknown; activated?: boolean; passwordReset?: boolean } | null;

  if (account) return <Navigate to={safeReturnPath(state?.from)} replace />;
  if (status !== 'ready') return <RequireAccount><></></RequireAccount>;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await login(userCode, password, rememberMe); }
    catch (issue) { setError(issue instanceof Error ? issue.message : text('SignInFailed', 'Sign-in failed.')); }
    finally { setPassword(''); setShowPassword(false); setBusy(false); }
  }

  return <AuthCard title={text('SignIn', 'Sign in')}>
    {state?.passwordReset && <p role="status">{text('PasswordResetComplete', 'Password reset. Sign in with your new password.')}</p>}
    {state?.activated && <p role="status">{text('AccountActivated', 'Account activated. Sign in with your new password.')}</p>}
    <form onSubmit={submit}>
      <BsInputControl label={text('UserCode', 'User code')} fieldName="userCode" controlType="TXT" autoComplete="username" required maxLength={50}
        value={userCode} onChange={event => setUserCode(event.target.value)} />
      <BsInputControl label={text('Password', 'Password')} fieldName="password" autoComplete="current-password" required maxLength={128}
        controlType={showPassword ? 'TXT' : 'PWD'} value={password} onChange={event => setPassword(event.target.value)} />
      <BsCheckboxControl controlType="CHK" checked={showPassword} onValueChange={setShowPassword}
        label={text('ShowPassword', 'Show password')} />
      <BsCheckboxControl name="rememberMe" controlType="CHK" checked={rememberMe} onValueChange={setRememberMe}
        label={text('RememberMe', 'Remember me')} />
      {error && <p role="alert">{error}</p>}
      <div className="app-actions auth-actions"><BsButtonControl type="submit" variant="primary" loading={busy}>{text('SignIn', 'Sign in')}</BsButtonControl>
      <BsButtonControl type="button" variant="secondary" onClick={() => navigate('/forgot-password',{state:{from:state?.from}})}>{text('ForgotPassword','Forgot password?')}</BsButtonControl></div>
    </form>
  </AuthCard>;
}

export function ActivationPage({ reset = false }: { reset?: boolean }) {
  const { status, restore } = useAuth();
  const text = useBsMessages();
  // Wait for account restoration before capturing/clearing the one-time URL fragment.
  // AppProviders changes its key when the restored account becomes known.
  if (status === 'loading') return <p className="auth-status" role="status">{text('CheckingSession', 'Checking session…')}</p>;
  if (status === 'error') return <div className="auth-status" role="alert">
    <p>{text('SessionCheckFailed', 'Could not check the session.')}</p>
    <BsButtonControl variant="primary" onClick={() => restore()}>{text('Retry', 'Retry')}</BsButtonControl>
  </div>;
  return <AccountPasswordForm reset={reset} />;
}

function AccountPasswordForm({ reset }: { reset: boolean }) {
  const navigate = useNavigate();
  const { restore } = useAuth();
  const location = useLocation();
  const text = useBsMessages();
  const [token] = useState(() => location.hash.slice(1));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (location.hash) window.history.replaceState(window.history.state, '', location.pathname); }, [location.hash, location.pathname]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirmation) { setError(text('PasswordsDoNotMatch', 'Passwords do not match.')); return; }
    setBusy(true);
    setError('');
    try {
      await authWrite(reset ? 'reset-password' : 'activate', { token, password });
      if (reset) restore(true);
      navigate('/login', { replace: true, state: { activated: !reset, passwordReset: reset } });
    } catch (issue) { setError(reset && normalizeApiFailure(issue).status === 422 ? text('ResetLinkUnavailable','This reset link is invalid, expired, or already used. Request a new link.') : issue instanceof Error ? issue.message : text('RequestFailed','The request could not be completed.')); }
    finally { setPassword(''); setConfirmation(''); setBusy(false); }
  }

  return <AuthCard title={text(reset ? 'ResetPassword' : 'ActivateAccount', reset ? 'Reset password' : 'Activate account')}>
    {token.length !== 43 ? <p role="alert">{text(reset ? 'OpenPasswordResetEmail' : 'OpenActivationEmailLink', reset ? 'Open the link from your password reset email.' : 'Open the link from your activation email.')}</p> :
      <form onSubmit={submit}>
        <BsInputControl label={text('NewPassword', 'New password')} fieldName="password" controlType="PWD" required minLength={12} maxLength={128}
          autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} />
        <BsInputControl label={text('ConfirmPassword', 'Confirm password')} fieldName="confirmation" controlType="PWD" required maxLength={128}
          autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        {error && <p role="alert">{error}</p>}
        <BsButtonControl type="submit" variant="primary" loading={busy}>{text('SetPassword', 'Set password')}</BsButtonControl>
      </form>}
  </AuthCard>;
}

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  useBrowserPageTitle(title,'');
  return <main className="auth-screen">
    <section className="auth-card">
      <p>BTS Office Employee</p><h1>{title}</h1>
      <BsFieldScope controls={{ layout: 'horizontal', reserveMessageSpace: false }}>{children}</BsFieldScope>
    </section>
  </main>;
}

export function ForgotPasswordPage() {
  const text = useBsMessages();
  const navigate = useNavigate();
  const location=useLocation();
  const [identifier,setIdentifier] = useState('');
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); if(busy)return;setBusy(true);setError('');
    try { await authWrite('forgot-password',{identifier});setSent(true); }
    catch(issue) {setError(issue instanceof Error?issue.message:String(issue));}
    finally {setBusy(false);}
  }
  return <AuthCard title={text('ForgotPassword','Forgot password?')}>
    {sent?<p role="status">{text('RecoveryAcknowledgement','If this account is eligible, password reset instructions will be sent.')}</p>:<form onSubmit={submit}>
      <BsInputControl fieldName="identifier" label={text('UserCode','User code')} controlType="TXT" required maxLength={50} autoComplete="username" value={identifier} onChange={event=>setIdentifier(event.target.value)}/>
      {error&&<p role="alert">{error}</p>}
      <BsButtonControl variant="primary" type="submit" loading={busy}>{text('SendResetInstructions','Send reset instructions')}</BsButtonControl>
    </form>}
    <BsButtonControl variant="secondary" type="button" onClick={()=>navigate('/login',{state:location.state})}>{text('BackToLogin','Back to login')}</BsButtonControl>
  </AuthCard>;
}
