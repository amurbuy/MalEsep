import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'

import { Dialog } from '@/components/Dialog'
import { Field } from '@/components/Field'
import { FormError } from '@/components/FormError'
import { Button } from '@/components/ui/button'
import { useMembershipCache } from '@/features/auth/useMe'
import { useRefreshOnError } from '@/lib/useAction'
import { useForm } from '@/lib/useForm'
import { usePageTitle } from '@/lib/usePageTitle'
import { collapseSpaces } from '@/lib/validation'
import { deleteFarm, updateFarm, type Farm } from './api'
import { FarmForm } from './FarmForm'
import { canManageFarm, isOwner } from './permissions'
import { useFarm } from './useFarm'

export function FarmSettingsPage() {
  const { t } = useTranslation()
  const farm = useFarm()
  const queryClient = useQueryClient()
  const refreshOnError = useRefreshOnError()
  const [saved, setSaved] = useState(false)
  const [deleting, setDeleting] = useState(false)
  usePageTitle(t('farms.settings'))

  if (!canManageFarm(farm.my_role)) return <Navigate to=".." relative="path" replace />

  return (
    <>
      <div className="flex flex-col items-start gap-1">
        <Link
          to=".."
          relative="path"
          className="-ml-1 inline-flex min-h-12 items-center rounded-md px-1 font-medium break-words text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {t('farms.back')}
        </Link>
        <h1 className="text-3xl leading-tight font-medium">{t('farms.settings')}</h1>
      </div>
      <FarmForm
        initial={farm}
        submitLabel={t('common.save')}
        onChange={() => setSaved(false)}
        onSubmit={async (details) => {
          setSaved(false)
          await refreshOnError(() => updateFarm(farm.id, details))
          setSaved(true)
          await queryClient.invalidateQueries()
        }}
      >
        <p role="status" className="text-center text-sm empty:-mt-5">
          {saved && t('common.saved')}
        </p>
      </FarmForm>
      {isOwner(farm.my_role) && (
        <section className="flex flex-col items-start gap-3 border-t pt-6">
          <h2 className="text-xl font-medium">{t('farms.deleteTitle')}</h2>
          <p className="max-w-prose text-muted-foreground">{t('farms.deleteText')}</p>
          <Button variant="outline" className="text-destructive" onClick={() => setDeleting(true)}>
            {t('farms.delete')}
          </Button>
        </section>
      )}
      {deleting && <DeleteFarmDialog farm={farm} onClose={() => setDeleting(false)} />}
    </>
  )
}

function DeleteFarmDialog({ farm, onClose }: { farm: Farm; onClose: () => void }) {
  const { t } = useTranslation()
  const memberships = useMembershipCache()
  const refreshOnError = useRefreshOnError()
  const form = useForm(
    {
      name: (value) =>
        collapseSpaces(value) === collapseSpaces(farm.name)
          ? undefined
          : 'errors.confirm_name_mismatch',
    },
    async () => {
      await refreshOnError(() => deleteFarm(farm.id, farm.name))
      await memberships.remove(farm.id) // FarmScope then leaves the page.
    },
  )
  return (
    <Dialog title={t('farms.deleteTitle')} locked={form.pending} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => void form.onSubmit(event)}
        className="flex flex-col gap-5"
      >
        <FormError error={form.formError} />
        <p className="break-words">{t('farms.deleteConfirm', { farm: farm.name })}</p>
        <Field {...form.field('name')} label={t('farms.name')} autoComplete="off" data-autofocus />
        <Button type="submit" variant="destructive" disabled={form.pending}>
          {t('farms.deleteAction')}
        </Button>
      </form>
    </Dialog>
  )
}
