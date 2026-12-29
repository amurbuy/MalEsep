import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { useMe, useMembershipCache } from '@/features/auth/useMe'
import { fetchMembers, removeMember, type Farm, type Member } from './api'
import { InviteDialog } from './InviteDialog'
import { MemberDialog } from './MemberDialog'
import { canManageFarm, canRemove, isOwner } from './permissions'

export function Members({ farm }: { farm: Farm }) {
  const { t } = useTranslation()
  const me = useMe()
  const memberships = useMembershipCache()
  const [inviting, setInviting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [selected, setSelected] = useState<Member>()
  const members = useQuery({
    queryKey: ['members', farm.id],
    queryFn: () => fetchMembers(farm.id),
    retry: false,
  })

  return (
    <section aria-labelledby="members-title" className="flex flex-col gap-4">
      <div className="flex min-h-12 items-center justify-between gap-4">
        <h2 id="members-title" className="text-xl font-medium">
          {t('members.title')}
        </h2>
        {canManageFarm(farm.my_role) && (
          <Button onClick={() => setInviting(true)}>{t('members.invite')}</Button>
        )}
      </div>

      {members.data ? (
        <ul className="divide-y rounded-xl border bg-card">
          {members.data.map((member) => {
            const isMe = member.user_id === me.id
            return (
              <li
                key={member.user_id}
                className="flex min-h-18 items-center justify-between gap-4 py-2 pr-2 pl-5"
              >
                <div className="min-w-0">
                  <p className="font-medium break-words">
                    {member.name}
                    {isMe && (
                      <span className="font-normal text-muted-foreground"> {t('members.you')}</span>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{t(`roles.${member.role}`)}</p>
                </div>
                {!isMe && canRemove(farm.my_role, member.role) && (
                  <Button
                    variant="ghost"
                    className="px-3 text-primary"
                    aria-label={t('members.manage', { name: member.name })}
                    onClick={() => setSelected(member)}
                  >
                    {t('members.change')}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <QueryState query={members} />
      )}

      {!isOwner(farm.my_role) && (
        <Button variant="outline" className="self-start" onClick={() => setLeaving(true)}>
          {t('members.leave')}
        </Button>
      )}

      {inviting && <InviteDialog farm={farm} onClose={() => setInviting(false)} />}
      {selected && (
        <MemberDialog farm={farm} member={selected} onClose={() => setSelected(undefined)} />
      )}
      {leaving && (
        <ConfirmDialog
          title={t('members.leaveTitle')}
          text={t('members.leaveText', { farm: farm.name })}
          action={t('members.leaveAction')}
          onClose={() => setLeaving(false)}
          onCancel={() => setLeaving(false)}
          onConfirm={async () => {
            await removeMember(farm.id, me.id)
            await memberships.remove(farm.id)
          }}
        />
      )}
    </section>
  )
}
