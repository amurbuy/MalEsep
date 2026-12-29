import { useTranslation } from 'react-i18next'

/** Wordmark with a flat "ram's horn" (қошқар мүйіз) mark, a traditional Kazakh ornament. */
export function Brand() {
  const { t } = useTranslation()
  return (
    <span className="flex items-center gap-2 text-lg leading-none font-semibold">
      <svg
        aria-hidden
        viewBox="0 0 32 32"
        className="size-8 text-primary"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <path d="M16 28V13C16 5 28 4 28 12c0 6-7 6-7 1" />
        <path d="M16 13C16 5 4 4 4 12c0 6 7 6 7 1" />
      </svg>
      {t('app.name')}
    </span>
  )
}
