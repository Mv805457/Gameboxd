import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type Mode = 'login' | 'register' | 'forgot' | 'reset' | 'verify';
type Fields = { email: string; username: string; password: string; confirm: string };
const copy: Record<Mode, { eyebrow: string; title: string; description: string }> = {
  login: {
    eyebrow: 'WELCOME BACK',
    title: 'Good to see you again',
    description: 'Your games are right where you left them.',
  },
  register: {
    eyebrow: 'JOIN THE COMMUNITY',
    title: 'Make every game count',
    description: 'A home for your games, your progress, and the stories in between.',
  },
  forgot: {
    eyebrow: 'ACCOUNT RECOVERY',
    title: 'Forgot your password?',
    description: 'We’ll send you a link to choose a new one.',
  },
  reset: {
    eyebrow: 'ACCOUNT RECOVERY',
    title: 'Choose a new password',
    description: 'Make it at least 12 characters long.',
  },
  verify: {
    eyebrow: 'ONE LAST STEP',
    title: 'Verify your email',
    description: 'Confirm your email address to start using GameLog.',
  },
};

export default function AuthPage({ mode }: { mode: Mode }) {
  const { call, login, renew } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [providers, setProviders] = useState<{ google: boolean; github: boolean } | null>(null);
  const oauthResult = params.get('oauth');
  const oauthCode = params.get('code');
  useEffect(() => {
    if (oauthResult !== 'success' || !renew) return;
    void renew()
      .then(() => navigate('/library', { replace: true }))
      .catch(() => setError('OAuth sign-in could not be completed. Please try again.'));
  }, [oauthResult, renew, navigate]);
  useEffect(() => {
    if (mode !== 'login') return;
    let live = true;
    void (async () => {
      try {
        const result = await call<{ google: boolean; github: boolean }>('/auth/oauth/providers');
        if (live && result) setProviders(result);
      } catch {
        // OAuth buttons stay hidden when the provider list is unavailable.
      }
    })();
    return () => {
      live = false;
    };
  }, [mode, call]);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Fields>();
  useEffect(() => {
    setMessage('');
    setError('');
    reset();
  }, [mode, reset]);
  const password = watch('password');
  async function submit(data: Fields) {
    setError('');
    setMessage('');
    try {
      if (mode === 'login') {
        await login(data.email, data.password);
        navigate('/library');
        return;
      }
      if (mode === 'register') {
        const result = await call<{ message: string }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: data.email,
            username: data.username,
            password: data.password,
          }),
        });
        setMessage(result.message);
        return;
      }
      if (mode === 'forgot') {
        const result = await call<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: data.email }),
        });
        setMessage(result.message);
        return;
      }
      if (mode === 'reset') {
        const result = await call<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, password: data.password }),
        });
        setMessage(result.message);
        navigate('/reset-password', { replace: true });
        return;
      }
      if (mode === 'verify') {
        const result = await call<{ message: string }>(
          token ? '/auth/verify-email' : '/auth/resend-verification',
          { method: 'POST', body: JSON.stringify(token ? { token } : { email: data.email }) },
        );
        setMessage(result.message);
        navigate('/verify-email', { replace: true });
      }
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Something went wrong. Please try again.',
      );
    }
  }
  const emailField =
    mode === 'login' || mode === 'register' || mode === 'forgot' || (mode === 'verify' && !token);
  const passwordField = mode === 'login' || mode === 'register' || mode === 'reset';
  const confirmField = mode === 'register' || mode === 'reset';
  return (
    <div className="auth-layout">
      <div className="auth-aside">
        <div className="auth-aside-inner">
          <div className="eyebrow">
            <span className="eyebrow-line" /> A SPACE FOR PLAYERS
          </div>
          <p>
            Good games
            <br />
            deserve to be
            <br />
            <em>remembered.</em>
          </p>
          <div className="auth-aside-foot">YOUR GAMES. YOUR HISTORY. YOUR STORY.</div>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-box">
          <div className="eyebrow">
            <span className="eyebrow-line" /> {copy[mode].eyebrow}
          </div>
          <h1>
            {copy[mode].title}
            <span>.</span>
          </h1>
          <p className="auth-intro">{copy[mode].description}</p>
          {oauthResult === 'error' && (
            <ErrorNotice
              message={
                oauthCode === 'ACCOUNT_EXISTS_LINK_REQUIRED'
                  ? 'An account with this email already exists. Sign in with your password, then link this provider in Settings.'
                  : oauthCode === 'ACCOUNT_ALREADY_LINKED'
                    ? 'That provider account is already linked to another GameLog user.'
                    : oauthCode === 'ACCOUNT_SUSPENDED'
                      ? 'This account is suspended.'
                      : 'OAuth sign-in did not complete. Please try again.'
              }
            />
          )}
          {oauthResult === 'success' && (
            <p className="success-text" role="status">
              Signed in. Opening your library…
            </p>
          )}
          {providers && (providers.google || providers.github) && (
            <div className="oauth-buttons">
              {providers.google && (
                <a
                  className="button button-outline full-width"
                  href="/api/v1/auth/oauth/google/start"
                >
                  Continue with Google
                </a>
              )}
              {providers.github && (
                <a
                  className="button button-outline full-width"
                  href="/api/v1/auth/oauth/github/start"
                >
                  Continue with GitHub
                </a>
              )}
              <span className="oauth-divider">or use email</span>
            </div>
          )}
          {message ? (
            <div className="notice notice-success" role="status">
              <p>{message}</p>
              <Link className="text-link" to="/login">
                Go to sign in
              </Link>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit(submit)} noValidate>
              {mode === 'register' && (
                <label>
                  Username
                  <input
                    autoComplete="username"
                    placeholder="Your player name"
                    {...register('username', {
                      required: 'Enter a username.',
                      minLength: { value: 3, message: 'Use at least 3 characters.' },
                      maxLength: { value: 30, message: 'Use at most 30 characters.' },
                      pattern: {
                        value: /^[a-zA-Z0-9_]+$/,
                        message: 'Use letters, numbers, and underscores.',
                      },
                    })}
                  />
                  {errors.username && (
                    <span className="field-error">{errors.username.message}</span>
                  )}
                </label>
              )}
              {emailField && (
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    {...register('email', {
                      required: 'Enter your email address.',
                      pattern: { value: /^\S+@\S+\.\S+$/, message: 'Enter a valid email address.' },
                    })}
                  />
                  {errors.email && <span className="field-error">{errors.email.message}</span>}
                </label>
              )}
              {passwordField && (
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'login' ? 'Your password' : 'At least 12 characters'}
                    {...register('password', {
                      required: 'Enter a password.',
                      minLength:
                        mode === 'login'
                          ? undefined
                          : { value: 12, message: 'Use at least 12 characters.' },
                      maxLength: { value: 128, message: 'Use at most 128 characters.' },
                    })}
                  />
                  {errors.password && (
                    <span className="field-error">{errors.password.message}</span>
                  )}
                </label>
              )}
              {confirmField && (
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    {...register('confirm', {
                      required: 'Confirm your password.',
                      validate: (value) => value === password || 'Passwords do not match.',
                    })}
                  />
                  {errors.confirm && <span className="field-error">{errors.confirm.message}</span>}
                </label>
              )}
              {mode === 'login' && (
                <Link className="forgot-link" to="/forgot-password">
                  Forgot password?
                </Link>
              )}
              {mode === 'reset' && !token && (
                <ErrorNotice message="This reset link is missing a token. Request a new one." />
              )}
              {error && <ErrorNotice message={error} />}
              <button
                className="button full-width auth-submit"
                type="submit"
                disabled={isSubmitting || (mode === 'reset' && !token)}
              >
                {isSubmitting
                  ? 'Please wait…'
                  : mode === 'login'
                    ? 'Sign in'
                    : mode === 'register'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset link'
                        : mode === 'reset'
                          ? 'Reset password'
                          : token
                            ? 'Verify email'
                            : 'Resend verification email'}
              </button>
            </form>
          )}
          <div className="auth-switch">
            {mode === 'login' ? (
              <>
                New to GameLog? <Link to="/register">Create an account</Link>
                <br />
                <Link to="/verify-email">Resend verification email</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
