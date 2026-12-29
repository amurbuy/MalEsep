import { useTranslation } from 'react-i18next'

/** Always in the DOM, so screen readers announce the message when it appears. */
export function FormError({ error }: { error?: string }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="empty:-mb-5">
      {error && (
        <p className="rounded-md bg-destructive/8 px-4 py-3 text-destructive">{t(error)}</p>
      )}
    </div>
  )
}
