/** Sign-in, two-factor, authenticator enrolment and set-password screens for staff. */
import React, { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { auth, type Me } from './api'
import { Card, ErrorBox, Field, Logo, StepHeading } from './ui'

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto max-w-md px-4 py-10">
        <header>
          <Logo />
        </header>
        <main id="main" className="mt-6">
          <Card>{children}</Card>
        </main>
      </div>
    </div>
  )
}

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<'password' | 'code'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [useBackup, setUseBackup] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await auth('sign-in/email', { email: email.trim(), password })
    setBusy(false)
    setPassword('')
    if (!res.ok) return setError(res.status === 429 ? 'Too many attempts. Wait 15 minutes and try again.' : 'That email and password don’t match an active staff account.')
    if (res.data.twoFactorRedirect) setStep('code')
    else onSignedIn()
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await auth(useBackup ? 'two-factor/verify-backup-code' : 'two-factor/verify-totp', { code: code.replace(/\s/g, '') })
    setBusy(false)
    setCode('')
    if (!res.ok) return setError(res.status === 429 ? 'Too many attempts. Wait 15 minutes and try again.' : 'That code didn’t work. Codes change every 30 seconds: try the current one.')
    onSignedIn()
  }

  if (step === 'code')
    return (
      <Shell>
        <StepHeading>Enter your code</StepHeading>
        <form onSubmit={submitCode} noValidate>
          <Field
            id="code"
            label={useBackup ? 'Backup code' : '6-digit code from your authenticator app'}
            value={code}
            onChange={setCode}
            autoComplete="one-time-code"
            inputMode={useBackup ? 'text' : 'numeric'}
            maxLength={useBackup ? 24 : 7}
          />
          <ErrorBox message={error} />
          <button type="submit" className="btn-navy mt-6 w-full" disabled={busy}>
            {busy ? 'Checking…' : 'Continue'}
          </button>
        </form>
        <button type="button" className="text-link mt-4 text-base" onClick={() => setUseBackup(!useBackup)}>
          {useBackup ? 'Use my authenticator app instead' : 'I can’t use my authenticator app'}
        </button>
      </Shell>
    )

  return (
    <Shell>
      <StepHeading>Staff sign in</StepHeading>
      <form onSubmit={submitPassword} noValidate>
        <Field id="email" label="Email address" type="email" value={email} onChange={setEmail} autoComplete="username" inputMode="email" />
        <Field id="password" label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        <ErrorBox message={error} />
        <button type="submit" className="btn-navy mt-6 w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-4 text-base text-ink-muted">Forgotten your password? Ask the clinic owner to send you a new link.</p>
    </Shell>
  )
}

/** First sign-in: every staff account must add an authenticator app before doing anything else. */
export function EnrolMfa({ me, onDone, onSignOut }: { me: Me; onDone: () => void; onSignOut: () => void }) {
  const [password, setPassword] = useState('')
  const [setup, setSetup] = useState<{ uri: string; secret: string; backupCodes: string[] } | null>(null)
  const [saved, setSaved] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await auth('two-factor/enable', { password })
    setBusy(false)
    setPassword('')
    if (!res.ok) return setError('That password isn’t right.')
    const uri = String(res.data.totpURI)
    setSetup({ uri, secret: new URL(uri).searchParams.get('secret') ?? '', backupCodes: (res.data.backupCodes as string[]) ?? [] })
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await auth('two-factor/verify-totp', { code: code.replace(/\s/g, '') })
    setBusy(false)
    if (!res.ok) return setError('That code didn’t work. Check the time on your phone is set automatically, then try the current code.')
    onDone()
  }

  return (
    <Shell>
      <StepHeading>Set up your authenticator app</StepHeading>
      <p className="mt-3 text-base">
        Hello {me.name.split(' ')[0]}. Staff accounts are protected by a code from an authenticator app (for example Google Authenticator,
        Microsoft Authenticator or 1Password) as well as your password.
      </p>
      {!setup ? (
        <form onSubmit={start} noValidate>
          <Field id="enrol-password" label="Confirm your password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
          <ErrorBox message={error} />
          <button type="submit" className="btn-navy mt-6 w-full" disabled={busy}>
            {busy ? 'Preparing…' : 'Continue'}
          </button>
        </form>
      ) : !saved ? (
        <div className="mt-5 text-base">
          <h2 className="text-lg font-semibold">1. Add Clinic Alpha to your app</h2>
          <p className="mt-2">In your authenticator app, add an account and choose Scan a QR code.</p>
          <QRCodeSVG
            value={setup.uri}
            size={256}
            level="M"
            marginSize={4}
            title="Scan to add Clinic Alpha to your authenticator app"
            className="mx-auto my-4 block h-auto max-w-full"
            style={{ forcedColorAdjust: 'none' }}
          />
          <p>
            Using the same phone? <a className="text-link" href={setup.uri}>Open in your authenticator app</a>.
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-link">Enter a setup key manually</summary>
            <p className="mt-2">Choose a time-based key in your app and enter this code without spaces.</p>
            <p className="mt-2 break-all rounded-lg bg-paper p-3 font-mono text-lg tracking-wider" aria-label={`Setup key ${setup.secret.split('').join(' ')}`}>
              {setup.secret.match(/.{1,4}/g)?.join(' ')}
            </p>
          </details>
          <h2 className="mt-6 text-lg font-semibold">2. Save your backup codes</h2>
          <p className="mt-2">Each works once if you lose your phone. Keep them somewhere safe and private. They won’t be shown again.</p>
          <ul className="mt-2 grid grid-cols-2 gap-2 font-mono">
            {setup.backupCodes.map((c) => (
              <li key={c} className="rounded bg-paper px-2 py-1">
                {c}
              </li>
            ))}
          </ul>
          <button type="button" className="btn-navy mt-6 w-full" onClick={() => setSaved(true)}>
            I’ve added the app and saved the codes
          </button>
        </div>
      ) : (
        <form onSubmit={verify} noValidate>
          <h2 className="mt-5 text-lg font-semibold">3. Enter the code your app shows</h2>
          <Field id="enrol-code" label="6-digit code" value={code} onChange={setCode} autoComplete="one-time-code" inputMode="numeric" maxLength={7} />
          <ErrorBox message={error} />
          <button type="submit" className="btn-navy mt-6 w-full" disabled={busy}>
            {busy ? 'Checking…' : 'Turn on and continue'}
          </button>
        </form>
      )}
      <button type="button" className="text-link mt-4 text-base" onClick={onSignOut}>
        Sign out
      </button>
    </Shell>
  )
}

/** The emailed link lands here with ?token=. The token is moved out of the address bar at once. */
export function SetPassword() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '')
  const [linkError] = useState(() => new URLSearchParams(window.location.search).get('error'))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 12) return setError('Use at least 12 characters. A few unrelated words works well.')
    if (password !== confirm) return setError('The two passwords don’t match.')
    setBusy(true)
    setError(null)
    const res = await auth('reset-password', { newPassword: password, token })
    setBusy(false)
    if (!res.ok) return setError('This link has expired or has already been used. Ask the clinic owner for a new one.')
    setDone(true)
  }

  if (done)
    return (
      <Shell>
        <StepHeading>Password set</StepHeading>
        <p className="mt-3 text-base">Next, sign in. You’ll be asked to set up an authenticator app.</p>
        <a href="/admin" className="btn-navy mt-6 w-full">
          Go to sign in
        </a>
      </Shell>
    )

  if (!token || linkError)
    return (
      <Shell>
        <StepHeading>This link doesn’t work</StepHeading>
        <p className="mt-3 text-base">It has expired or has already been used. Ask the clinic owner to send a new one.</p>
      </Shell>
    )

  return (
    <Shell>
      <StepHeading>Set your password</StepHeading>
      <form onSubmit={submit} noValidate>
        <Field id="new-password" label="New password" hint="At least 12 characters." type="password" value={password} onChange={setPassword} autoComplete="new-password" />
        <Field id="confirm-password" label="Type it again" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <ErrorBox message={error} />
        <button type="submit" className="btn-navy mt-6 w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Set password'}
        </button>
      </form>
    </Shell>
  )
}
