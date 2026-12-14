import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SubmissionDTO, SubmissionsPage as Page } from '@warp-request/types'
import { api } from '../lib/api'
import { useForms } from '../lib/useForms'

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function SubmissionsPage() {
  const { forms, error: formsError } = useForms()
  const [params, setParams] = useSearchParams()
  const formId = params.get('form') ?? forms?.[0]?.id

  const [items, setItems] = useState<SubmissionDTO[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function load(fromCursor?: string) {
    if (!formId) return
    setLoading(true)
    setError('')
    try {
      const qs = fromCursor ? `?cursor=${encodeURIComponent(fromCursor)}` : ''
      const page = await api<Page>(`/api/forms/${formId}/submissions${qs}`)
      setItems((prev) => (fromCursor ? [...prev, ...page.submissions] : page.submissions))
      setCursor(page.nextCursor)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setItems([])
    setCursor(null)
    load()
  }, [formId]) // `load` reads formId itself; re-run only when the form changes

  if (formsError) return <p className="error">{formsError}</p>
  if (!forms) return <p className="muted">Loading…</p>
  if (forms.length === 0) return <p className="muted">You don’t have any forms yet.</p>

  return (
    <section>
      <div className="page-header">
        <h1>Submissions</h1>
        {forms.length > 1 && (
          <select value={formId} onChange={(e) => setParams({ form: e.target.value })}>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.site.name}: {f.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      {!loading && items.length === 0 && !error ? (
        <div className="empty">
          <p>No submissions yet.</p>
          <p className="muted">When someone fills in your contact form, it will show up here.</p>
        </div>
      ) : (
        <ul className="submissions">
          {items.map((s) => (
            <li key={s.id} className="card">
              <div className="submission-meta">
                <strong>{s.name}</strong>
                <a href={`mailto:${s.email}`}>{s.email}</a>
                <time dateTime={s.createdAt} className="muted">
                  {dateFmt.format(new Date(s.createdAt))}
                </time>
              </div>
              <p className="submission-message">{s.message}</p>
            </li>
          ))}
        </ul>
      )}

      {loading && <p className="muted">Loading…</p>}
      {cursor && !loading && (
        <button className="btn" onClick={() => load(cursor)}>
          Load more
        </button>
      )}
    </section>
  )
}
