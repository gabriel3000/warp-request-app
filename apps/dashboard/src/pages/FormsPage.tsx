import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { FormSummary } from '@warp-request/types'
import { useForms } from '../lib/useForms'
import { buildEmbedSnippet } from '../lib/embedSnippet'

const apiUrl = import.meta.env.VITE_PUBLIC_API_URL ?? window.location.origin
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? 'YOUR_TURNSTILE_SITE_KEY'

export function FormsPage() {
  const { forms, error } = useForms()

  if (error) return <p className="error">{error}</p>
  if (!forms) return <p className="muted">Loading…</p>

  return (
    <section>
      <div className="page-header">
        <h1>Forms</h1>
      </div>
      {forms.length === 0 && <p className="muted">You don’t have any forms yet.</p>}
      {forms.map((f) => (
        <FormCard key={f.id} form={f} />
      ))}
    </section>
  )
}

function FormCard({ form }: { form: FormSummary }) {
  const [copied, setCopied] = useState(false)
  const snippet = buildEmbedSnippet({ apiUrl, formId: form.id, turnstileSiteKey: siteKey })

  async function copy() {
    await navigator.clipboard.writeText(snippet)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <article className="card">
      <div className="form-card-header">
        <div>
          <h2>{form.name}</h2>
          <p className="muted">
            {form.site.name} · {form.site.domain}
          </p>
        </div>
        <Link to={`/submissions?form=${form.id}`}>
          {form.submissionCount} submission{form.submissionCount === 1 ? '' : 's'} →
        </Link>
      </div>

      <dl className="details">
        <dt>Form ID</dt>
        <dd>
          <code>{form.id}</code>
        </dd>
        <dt>Notifications</dt>
        <dd>{form.notificationEmail ?? <span className="muted">Off</span>}</dd>
        <dt>Accepts posts from</dt>
        <dd>
          <code>https://{form.site.domain.replace(/^www\./, '')}</code> and its <code>www.</code> host
        </dd>
      </dl>

      <div className="snippet-header">
        <h3>Embed code</h3>
        <button className="btn" onClick={copy}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <p className="muted">Paste this into any page on {form.site.domain}. Style it with the <code>.warp-form</code> class.</p>
      <pre className="snippet">
        <code>{snippet}</code>
      </pre>
    </article>
  )
}
