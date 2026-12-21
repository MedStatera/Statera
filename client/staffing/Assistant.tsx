import { useState } from 'react'
import type { AssistantReply, InviteResponse, Role, Snapshot, Worker } from '../../shared/api-types'
import { Portrait } from '../ui/Portrait'
import { formatDate } from './format'

type Review = { kind: 'confirm'; worker: Worker; key: string; warning?: string }
type Result = Exclude<AssistantReply, { kind: 'review' }> | Review

export function Assistant({ role, snapshot, apply }: { role: Role; snapshot: Snapshot; apply: (s: Snapshot) => void }) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>()
  const { shift } = snapshot
  const path = '/api/shifts/' + encodeURIComponent(shift.id)
  const pending = result?.kind === 'confirm' || result?.kind === 'choose'
  const answer = (text: string) => setResult({ kind: 'answer', text })
  function review(worker: Worker) {
    if (role !== 'manager') return answer('Only a Manager can invite workers.')
    if (snapshot.assignments.some(a => a.workerId === worker.id))
      return answer(worker.name + ' already has an assignment. No invitation sent.')
    setResult({ kind: 'confirm', worker, key: crypto.randomUUID() })
  }

  async function ask(message: string) {
    if (!message.trim() || busy || pending) return
    setInput(message)
    setResult(undefined)
    setBusy(true)
    try {
      const res = await fetch(path + '/assistant', {
        method: 'POST',
        headers: { 'X-Demo-Role': role },
        body: message,
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) {
        if (res.status === 503) {
          const problem = await res.json()
          return answer((problem.error?.message ?? 'Groq is unavailable.') + ' No invitation was sent.')
        }
        throw new Error()
      }
      const data: AssistantReply = await res.json()
      if (data.kind === 'review') review(data.worker)
      else setResult(data)
    } catch {
      answer('I couldn’t verify current shift data. Please try again. No invitation was sent.')
    } finally {
      setBusy(false)
    }
  }

  async function confirm(plan: Review) {
    if (busy || role !== 'manager') return
    setBusy(true)
    const { worker, key } = plan
    try {
      const response = await fetch(path + '/workers/' + encodeURIComponent(worker.id) + '/invite', {
        method: 'POST',
        headers: { 'X-Demo-Role': role, 'Idempotency-Key': key },
        signal: AbortSignal.timeout(10000),
      })
      if ([400, 403, 404, 409].includes(response.status)) {
        const problem = await response.json()
        return answer('Request rejected. ' + problem.error.message)
      }
      if (!response.ok) throw new Error()
      const { invitation, snapshot: current }: InviteResponse = await response.json()
      if (invitation.workerId !== worker.id || invitation.shiftId !== shift.id) throw new Error()
      apply(current)
      answer(
        'Invitation recorded for ' +
          worker.name +
          ' · ' +
          shift.title +
          '. ' +
          (current.assignments.some(a => a.workerId === worker.id) ? '' : 'The assignment is no longer on the roster.'),
      )
    } catch {
      try {
        const read = await fetch(path, {
          cache: 'no-store',
          headers: { 'X-Demo-Role': role },
          signal: AbortSignal.timeout(5000),
        })
        if (!read.ok) throw new Error()
        const current: Snapshot = await read.json()
        const assignment = current.assignments.find(a => a.workerId === worker.id)
        apply(current)
        if (assignment)
          return answer(
            'The receipt was lost. The roster shows ' +
              worker.name +
              ' as ' +
              assignment.participation +
              '. I can’t tell which request recorded it.',
          )
        setResult({
          ...plan,
          warning: 'No receipt received. The latest roster shows no assignment. You can safely retry.',
        })
      } catch {
        setResult({
          ...plan,
          warning:
            'I couldn’t verify the invitation or reach the roster. The invitation may have been recorded. Retry uses the same request ID.',
        })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel assistant" aria-label="Shift assistant">
      <form
        onSubmit={e => {
          e.preventDefault()
          void ask(input)
        }}
      >
        <strong>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M10 3Q11 12 20 13Q11 14 10 23Q9 14 0 13Q9 12 10 3M19 0Q19 5 24 5Q19 6 19 10Q18 6 14 5Q18 5 19 0" />
          </svg>
          Shift assistant
        </strong>
        <input
          aria-label="Ask about this shift"
          placeholder="Ask about this shift…"
          disabled={busy || pending}
          value={input}
          maxLength={500}
          onChange={e => {
            setInput(e.target.value)
            setResult(undefined)
          }}
        />
        <button className="primary" disabled={busy || pending || !input.trim()}>
          Ask ↑
        </button>
      </form>
      <div aria-live="polite">
        {busy ? (
          <p>{result?.kind === 'confirm' ? 'Verifying invitation…' : 'Checking this shift…'}</p>
        ) : (
          <>
            {!result && (
              <div className="suggestions">
                {[
                  'Who’s checked in and how many spots are open?',
                  'Recent activity',
                  ...(role === 'manager' ? ['Invite Alex'] : []),
                ].map(q => (
                  <button key={q} onClick={() => ask(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
            {result?.kind === 'answer' && <p>{result.text}</p>}
            {result?.kind === 'choose' && (
              <>
                <p>Which worker do you mean?</p>
                <div className="suggestions">
                  {result.workers.map(w => (
                    <button key={w.id} onClick={() => review(w)}>
                      <Portrait {...w} />
                      {w.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            {result?.kind === 'confirm' && (
              <>
                <p>
                  <b>
                    Invite {result.worker.name} to {shift.title}?
                  </b>
                  <br />
                  {shift.location} ·{' '}
                  {formatDate(shift.startsAt, shift.timeZone, { dateStyle: 'medium', timeStyle: 'short' })} –{' '}
                  {formatDate(shift.endsAt, shift.timeZone, { timeStyle: 'short' })} ({shift.timeZone})
                </p>
                {result.warning && <p role="alert">{result.warning}</p>}
                <button className="primary" onClick={() => confirm(result)}>
                  {result.warning ? 'Retry invitation' : 'Confirm invitation'}
                </button>
              </>
            )}
            {pending && (
              <button
                onClick={() => {
                  setInput('')
                  answer(
                    result.kind === 'confirm' && result.warning
                      ? 'Retry dismissed. The original result remains uncertain.'
                      : 'Cancelled. No invitation was sent.',
                  )
                }}
              >
                {result.kind === 'confirm' && result.warning ? 'Dismiss' : 'Cancel'}
              </button>
            )}
            {result?.kind === 'answer' && (
              <button
                onClick={() => {
                  setInput('')
                  setResult(undefined)
                }}
              >
                Clear
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
