import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'

import { SteppeScene } from '@/components/SteppeScene'
import { Button } from '@/components/ui/button'
import { useMe } from '@/features/auth/useMe'
import { usePageTitle } from '@/lib/usePageTitle'
import { readLastFarm } from './lastFarm'

/** "/": opens the farm used last time, or offers to create the first one. */
export function StartPage() {
  const { t } = useTranslation()
  const { id, memberships } = useMe()
  usePageTitle(t('farms.title'))

  const last = readLastFarm(id)
  const farm = memberships.find((membership) => membership.farm_id === last) ?? memberships[0]
  if (farm) return <Navigate to={`/farms/${farm.farm_id}`} replace />

  return (
    <>
      <SteppeScene className="h-44 w-full rounded-xl sm:h-56" />
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-medium">{t('farms.emptyTitle')}</h1>
        <p className="max-w-prose text-muted-foreground">{t('farms.emptyText')}</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild>
          <Link to="/farms/new">{t('farms.create')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/invite">{t('invite.enterCode')}</Link>
        </Button>
      </div>
    </>
  )
}
