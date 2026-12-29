import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errorKey'
import { Button } from './ui/button'

type QueryStateProps = { query: { error: unknown; refetch: () => unknown } }

/** What to show while there is no data yet: loading, or the error with a retry button. */
export function QueryState({ query }: QueryStateProps) {
  const { t } = useTranslation()
  if (!query.error) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <p>{t(errorKey(query.error))}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>
        {t('common.retry')}
      </Button>
    </div>
  )
}
