import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ApiStatus } from '@/features/health/ApiStatus'

export function App() {
  // One QueryClient per app instance (holds the server-data cache).
  const [queryClient] = useState(() => new QueryClient())
  const { t } = useTranslation()

  return (
    <QueryClientProvider client={queryClient}>
      <div className="mx-auto flex min-h-svh max-w-md flex-col gap-6 p-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t('app.name')}</h1>
            <p className="text-muted-foreground">{t('app.tagline')}</p>
          </div>
          <LanguageSwitcher />
        </header>

        <main className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">{t('home.welcome')}</h2>
          <p>{t('home.description')}</p>
          <ApiStatus />
        </main>
      </div>
    </QueryClientProvider>
  )
}
