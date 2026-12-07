/**
 * Staff workspace (/admin during development; proposed home admin.clinicalpha.co.uk).
 * Loaded only on /admin routes, outside the public site's header, footer and consent banner.
 * Every permission is enforced by the server; this UI only hides what a person can't use.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { auth, v1, type Me } from './api'
import { EnrolMfa, SetPassword, SignIn } from './Access'
import Workspace from './Workspace'
import { ErrorBox } from './ui'

function useNoIndex() {
  useEffect(() => {
    document.title = 'Clinic Alpha staff'
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'robots'
      document.head.appendChild(meta)
    }
    meta.content = 'noindex, nofollow'
  }, [])
}

function Gate() {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'signed-out' } | { kind: 'error'; message: string } | { kind: 'ready'; me: Me }>({ kind: 'loading' })
  const refresh = useCallback(async () => {
    const res = await v1<Me>('GET', 'staff/me')
    if (res.ok) setState({ kind: 'ready', me: res.data })
    else if (res.status === 401) setState({ kind: 'signed-out' })
    else
      setState({
        kind: 'error',
        message:
          res.status === 503
            ? `The staff workspace isn’t set up on this server yet.${res.missing ? ` Missing setting: ${res.missing}. Add it in Vercel (Production), then redeploy.` : ''}`
            : res.message,
      })
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const signOut = async () => {
    await auth('sign-out')
    setState({ kind: 'signed-out' })
  }

  if (state.kind === 'loading')
    return (
      <p role="status" className="p-10">
        Loading…
      </p>
    )
  if (state.kind === 'error')
    return (
      <div className="p-10">
        <ErrorBox message={state.message} />
      </div>
    )
  if (state.kind === 'signed-out') return <SignIn onSignedIn={refresh} />
  if (!state.me.mfaEnabled) return <EnrolMfa me={state.me} onDone={refresh} onSignOut={signOut} />
  return <Workspace me={state.me} onSignOut={signOut} />
}

export default function AdminApp() {
  useNoIndex()
  return (
    <Routes>
      <Route path="set-password" element={<SetPassword />} />
      <Route path="*" element={<Gate />} />
    </Routes>
  )
}
