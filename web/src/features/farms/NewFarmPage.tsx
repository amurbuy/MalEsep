import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useMembershipCache } from '@/features/auth/useMe'
import { useRefreshOnError } from '@/lib/useAction'
import { usePageTitle } from '@/lib/usePageTitle'
import { createFarm } from './api'
import { FarmForm } from './FarmForm'

export function NewFarmPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const memberships = useMembershipCache()
  const refreshOnError = useRefreshOnError()
  usePageTitle(t('farms.newTitle'))

  return (
    <>
      <h1 className="text-3xl leading-tight font-medium">{t('farms.newTitle')}</h1>
      <FarmForm
        submitLabel={t('farms.create')}
        onSubmit={async (details) => {
          const farm = await refreshOnError(() => createFarm(details))
          await memberships.add({ farm_id: farm.id, farm_name: farm.name, role: farm.my_role })
          await navigate(`/farms/${farm.id}`, { replace: true })
        }}
      />
    </>
  )
}
