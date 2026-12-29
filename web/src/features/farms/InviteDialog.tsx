import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/Dialog'
import { FormError } from '@/components/FormError'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/useAction'
import { createInvite, type Farm, type Invite, type InviteRole } from './api'
import { InviteCard } from './InviteCard'
import { isOwner } from './permissions'

export function InviteDialog({ farm, onClose }: { farm: Farm; onClose: () => void }) {
  const { t } = useTranslation()
  const [role, setRole] = useState<InviteRole>('member')
  const [invite, setInvite] = useState<Invite>()
  const { pending, error, run } = useAction()
  const roles: InviteRole[] = isOwner(farm.my_role) ? ['member', 'admin'] : ['member']

  return (
    <Dialog title={t('invite.title')} locked={pending} onClose={onClose}>
      {invite ? (
        <InviteCard farm={farm} invite={invite} />
      ) : (
        <>
          <FormError error={error} />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-muted-foreground">{t('invite.chooseRole')}</legend>
            {roles.map((option) => (
              <label
                key={option}
                className="flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors has-checked:border-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="role"
                  value={option}
                  checked={role === option}
                  onChange={() => setRole(option)}
                  className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
                />
                <span>
                  <span className="block font-medium">{t(`roles.${option}`)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {t(`invite.about.${option}`)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <Button
            disabled={pending}
            onClick={() => void run(async () => setInvite(await createInvite(farm.id, role)))}
          >
            {t('invite.create')}
          </Button>
        </>
      )}
    </Dialog>
  )
}
