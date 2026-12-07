/**
 * Which booking route is live, as decided by the server (BOOKING_ENGINE): Pabau ("legacy"),
 * native booking for approved testers ("pilot") or native booking for everyone ("native").
 * Keep patients on the clinic request form if the server cannot identify the booking route.
 */
import { useEffect, useState } from 'react'

export type Engine = 'legacy' | 'pilot' | 'native' | 'request'

let cached: Promise<Engine> | null = null

export function fetchEngine(): Promise<Engine> {
  cached ??= fetch('/api/v1/booking/config', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { engine?: string } | null) => (d?.engine === 'native' || d?.engine === 'pilot' || d?.engine === 'legacy' ? d.engine : 'request'))
    .catch(() => 'legacy' as Engine)
  return cached
}

/** null while loading. */
export function useBookingEngine(): Engine | null {
  const [engine, setEngine] = useState<Engine | null>(null)
  useEffect(() => {
    let live = true
    void fetchEngine().then((e) => live && setEngine(e))
    return () => {
      live = false
    }
  }, [])
  return engine
}

export type Slot = { time: string; offset: string }
export type Availability = {
  configured: boolean
  timeZone?: string
  service?: { name: string; pricePence: number; price: string; durationMinutes: number; modalities: string[] }
  days: { date: string; times: Slot[] }[]
}

export async function fetchAvailability(type: 'new' | 'follow-up'): Promise<Availability | null> {
  try {
    const r = await fetch(`/api/v1/availability?type=${type}`, { credentials: 'same-origin', cache: 'no-store' })
    return r.ok ? ((await r.json()) as Availability) : null
  } catch {
    return null
  }
}

export type PublicAppointment = {
  reference: string
  service: string
  serviceCode: string
  startsAt: string
  durationMinutes: number
  modality: string
  pricePence: number
  status: 'awaiting_confirmation' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  policyText: string | null
  cancellation: { allowed: boolean; noticeMinutes: number; fullRefundUnderPolicy: boolean }
}

export type PostResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string; details?: Record<string, unknown> }

export async function post<T>(path: string, body: unknown): Promise<PostResult<T>> {
  let response: Response
  try {
    response = await fetch(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    return { ok: false, status: 0, code: 'network', message: 'We couldn’t reach the booking system. Check your connection and try again.' }
  }
  const json = (await response.json().catch(() => null)) as { error?: { code: string; message: string; details?: Record<string, unknown> } } | null
  if (response.ok) return { ok: true, data: json as T }
  return { ok: false, status: response.status, code: json?.error?.code ?? 'error', message: json?.error?.message ?? 'Something went wrong. Please try again.', details: json?.error?.details }
}

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** "14:00 your time (Dubai)" when the visitor's device isn't on UK time, else null. */
export function localEquivalent(iso: string) {
  const zone = tz()
  if (!zone || zone === 'Europe/London') return null
  const at = new Date(iso)
  const uk = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(at)
  const local = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(at)
  const localDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: zone }).format(at)
  const ukDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Europe/London' }).format(at)
  if (uk === local && localDay === ukDay) return null
  return `${localDay !== ukDay ? localDay + ' ' : ''}${local} your time (${zone.split('/').pop()!.replace(/_/g, ' ')})`
}

export const formatPrice = (pence: number) => (pence === 0 ? 'Free' : `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`)

export const formatUkDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(new Date(iso)) + ' UK time'

/**
 * Whether the "available this week" message may be shown. In native mode it must be backed by
 * real free times between today and Sunday (UK). In legacy mode the owner-confirmed fact decides.
 */
export function useAvailableThisWeek(): boolean | null {
  const engine = useBookingEngine()
  const [answer, setAnswer] = useState<boolean | null>(null)
  useEffect(() => {
    if (engine === null) return
    if (engine !== 'native') return setAnswer(engine !== 'request')
    let live = true
    void fetchAvailability('new').then((a) => {
      if (!live) return
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())
      const weekday = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7
      const sunday = new Date(Date.parse(today + 'T00:00:00Z') + (6 - weekday) * 86_400_000).toISOString().slice(0, 10)
      setAnswer(Boolean(a?.configured && a.days.some((d) => d.date >= today && d.date <= sunday && d.times.length > 0)))
    })
    return () => {
      live = false
    }
  }, [engine])
  return answer
}
