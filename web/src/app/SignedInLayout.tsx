import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useMatch } from 'react-router'

import { Brand } from '@/components/Brand'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { fetchMe } from '@/features/auth/api'
import { logout } from '@/features/auth/session'
import { meKey } from '@/features/auth/useMe'
import { FarmSwitcher } from '@/features/farms/FarmSwitcher'
import { ApiStatus } from '@/features/health/ApiStatus'

export function SignedInLayout({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const me = useQuery({ queryKey: meKey(userId), queryFn: fetchMe, retry: false })
  const farmId = useMatch('/farms/:farmId/*')?.params.farmId

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col px-4">
      <header className="flex items-center justify-between gap-4 py-3">
        <Link
          to="/"
          className="shrink-0 rounded-md py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Brand />
        </Link>
        {me.data && me.data.memberships.length > 0 && (
          <FarmSwitcher memberships={me.data.memberships} currentId={farmId} />
        )}
      </header>

      <main className="flex flex-col gap-6 pt-6 pb-12">
        {me.data ? <Outlet context={me.data} /> : <QueryState query={me} />}
      </main>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t py-4">
        <div className="min-w-0">
          {me.data && (
            <p className="break-words">
              <span className="font-medium">{me.data.name}</span>{' '}
              <span className="text-muted-foreground tabular-nums">{me.data.phone}</span>
            </p>
          )}
          <ApiStatus />
        </div>
        <Button variant="outline" onClick={() => void logout()}>
          {t('common.logout')}
        </Button>
        <div className="w-full">
          <LanguageSwitcher />
        </div>
      </footer>
    </div>
  )
}
