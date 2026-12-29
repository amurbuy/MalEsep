import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Brand } from '@/components/Brand'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { Button } from '@/components/ui/button'
import { fetchMe, type Me } from '@/features/auth/api'
import { errorKey } from '@/features/auth/errorKey'
import { logout } from '@/features/auth/session'
import { ApiStatus } from '@/features/health/ApiStatus'
import { usePageTitle } from '@/lib/usePageTitle'

export function HomePage({ userId }: { userId: string }) {
  const { t } = useTranslation()
  usePageTitle(t('home.farms'))
  const me = useQuery({ queryKey: ['me', userId], queryFn: fetchMe, retry: false })

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col px-4">
      <header className="flex items-center justify-between py-3">
        <Brand />
        <LanguageSwitcher />
      </header>

      <main className="flex flex-col gap-4 pt-6 pb-12">
        <h1 className="text-3xl leading-tight font-medium">{t('home.farms')}</h1>
        {me.data ? (
          <Farms memberships={me.data.memberships} />
        ) : me.isError ? (
          <div role="alert" className="flex flex-col items-start gap-4">
            <p>{t(errorKey(me.error))}</p>
            <Button variant="outline" onClick={() => void me.refetch()}>
              {t('home.retry')}
            </Button>
          </div>
        ) : (
          <p role="status" className="text-muted-foreground">
            {t('home.loading')}
          </p>
        )}
      </main>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t py-4">
        <div>
          {me.data && (
            <p>
              <span className="font-medium">{me.data.name}</span>{' '}
              <span className="text-muted-foreground tabular-nums">{me.data.phone}</span>
            </p>
          )}
          <ApiStatus />
        </div>
        <Button variant="outline" onClick={() => void logout()}>
          {t('home.logout')}
        </Button>
      </footer>
    </div>
  )
}

function Farms({ memberships }: Pick<Me, 'memberships'>) {
  const { t } = useTranslation()
  if (memberships.length === 0) {
    return <p className="max-w-prose text-muted-foreground">{t('home.noFarms')}</p>
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {memberships.map((membership) => (
        <li
          key={membership.farm_id}
          className="flex min-h-16 items-center justify-between gap-4 px-5 py-3"
        >
          <span className="min-w-0 text-lg font-medium break-words">{membership.farm_name}</span>
          <span className="shrink-0 text-muted-foreground">{t(`roles.${membership.role}`)}</span>
        </li>
      ))}
    </ul>
  )
}
