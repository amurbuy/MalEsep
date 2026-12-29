import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Dialog } from '@/components/Dialog'
import { FormError } from '@/components/FormError'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/useAction'
import { changeRole, removeMember, type Farm, type Member } from './api'
import { isOwner } from './permissions'

type MemberDialogProps = { farm: Farm; member: Member; onClose: () => void }

/** What the owner or an admin can do with another member. */
export function MemberDialog({ farm, member, onClose }: MemberDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<'menu' | 'transfer' | 'remove'>('menu')
  const { pending, error, run } = useAction()
  const { name, user_id: userId } = member
  const otherRole = member.role === 'admin' ? 'member' : 'admin'

  const done = async (action: Promise<unknown>) => {
    await action
    onClose()
    await queryClient.invalidateQueries()
  }

  if (step === 'transfer') {
    return (
      <ConfirmDialog
        key={step}
        title={t('members.transferTitle', { name })}
        text={t('members.transferText', { name })}
        action={t('members.transferAction')}
        onClose={onClose}
        onCancel={() => setStep('menu')}
        onConfirm={() => done(changeRole(farm.id, userId, 'owner'))}
      />
    )
  }
  if (step === 'remove') {
    return (
      <ConfirmDialog
        key={step}
        title={t('members.removeTitle', { name })}
        text={t('members.removeText')}
        action={t('members.removeAction')}
        onClose={onClose}
        onCancel={() => setStep('menu')}
        onConfirm={() => done(removeMember(farm.id, userId))}
      />
    )
  }
  return (
    <Dialog key={step} title={name} locked={pending} onClose={onClose}>
      <FormError error={error} />
      <div className="flex flex-col gap-3">
        {isOwner(farm.my_role) && (
          <>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => void run(() => done(changeRole(farm.id, userId, otherRole)))}
            >
              {t(`members.make.${otherRole}`)}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setStep('transfer')}>
              {t('members.transfer')}
            </Button>
          </>
        )}
        <Button
          variant="outline"
          className="text-destructive"
          disabled={pending}
          onClick={() => setStep('remove')}
        >
          {t('members.remove')}
        </Button>
      </div>
    </Dialog>
  )
}
