import { useEffect, useState } from 'react'
import type { FormSummary } from '@warp-request/types'
import { api } from './api'

/** Loads the forms on every site the logged-in user owns. */
export function useForms() {
  const [forms, setForms] = useState<FormSummary[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api<FormSummary[]>('/api/forms')
      .then((f) => !cancelled && setForms(f))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [])

  return { forms, error }
}
