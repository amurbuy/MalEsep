import { Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/lib/usePageTitle'
import { Members } from './Members'
import { canManageFarm } from './permissions'
import { useFarm } from './useFarm'

export function FarmPage() {
  const { t } = useTranslation()
  const farm = useFarm()
  usePageTitle(farm.name)

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl leading-tight font-medium break-words">{farm.name}</h1>
          <p className="mt-1 break-words text-muted-foreground">
            {[farm.region, t('farms.myRole', { role: t(`roles.${farm.my_role}`) })]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {canManageFarm(farm.my_role) && (
          <Button asChild variant="outline" size="icon">
            <Link to="settings" aria-label={t('farms.settings')}>
              <Settings aria-hidden className="size-4.5" strokeWidth={1.5} />
            </Link>
          </Button>
        )}
      </div>
      <Members farm={farm} />
    </>
  )
}
