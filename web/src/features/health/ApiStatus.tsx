import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

type Health = { status: string; db: string }

async function fetchHealth(): Promise<Health> {
  // Relative URL: in dev the Vite server proxies /health to the FastAPI container.
  const response = await fetch('/health')
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as Health
}

export function ApiStatus() {
  const { t } = useTranslation()
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 10_000, // re-check every 10 s
    retry: false,
  })

  const ok = !isError && data?.status === 'ok'
  const label = isPending ? t('apiStatus.checking') : ok ? t('apiStatus.ok') : t('apiStatus.down')

  return (
    <div className="flex items-center gap-3 rounded-lg border p-4" role="status">
      <span
        aria-hidden
        className={cn(
          'size-3 rounded-full',
          isPending ? 'bg-muted-foreground' : ok ? 'bg-green-600' : 'bg-destructive',
        )}
      />
      <span className="text-muted-foreground">{t('apiStatus.label')}:</span>
      <span className="font-medium">{label}</span>
    </div>
  )
}
