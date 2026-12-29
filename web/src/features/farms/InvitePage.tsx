import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { FormError } from '@/components/FormError'
import { QueryState } from '@/components/QueryState'
import { SteppeScene } from '@/components/SteppeScene'
import { Button } from '@/components/ui/button'
import { useMembershipCache } from '@/features/auth/useMe'
import { ApiError } from '@/lib/api'
import { errorKey } from '@/lib/errorKey'
import { useAction } from '@/lib/useAction'
import { usePageTitle } from '@/lib/usePageTitle'
import { acceptInvite, previewInvite } from './api'

/** These answers are final: trying the same code again will not help. */
const FINAL_ERRORS = ['invite_not_found', 'invite_expired', 'already_member']

export function InvitePage() {
  const { t } = useTranslation()
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const memberships = useMembershipCache()
  const { pending, error, run } = useAction()
  usePageTitle(t('invite.pageTitle'))
  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => previewInvite(code),
    retry: false,
    staleTime: Infinity, // Do not spend the limited attempts on background refreshes.
  })

  if (invite.error instanceof ApiError && FINAL_ERRORS.includes(invite.error.code)) {
    return (
      <>
        <h1 className="text-3xl leading-tight font-medium">{t('invite.pageTitle')}</h1>
        <p role="alert">{t(errorKey(invite.error))}</p>
        <Button asChild variant="outline" className="self-start">
          <Link to="/">{t('farms.title')}</Link>
        </Button>
      </>
    )
  }
  if (!invite.data) return <QueryState query={invite} />

  return (
    <>
      <SteppeScene className="h-44 w-full rounded-xl sm:h-56" />
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-medium break-words">
          {t('invite.joinTitle', { farm: invite.data.farm_name })}
        </h1>
        <p className="text-muted-foreground">
          {t('farms.myRole', { role: t(`roles.${invite.data.role}`) })}.{' '}
          {t(`invite.about.${invite.data.role}`)}
        </p>
      </div>
      <FormError error={error} />
      <Button
        disabled={pending}
        className="sm:self-start"
        onClick={() =>
          void run(async () => {
            const membership = await acceptInvite(code)
            await memberships.add(membership)
            await navigate(`/farms/${membership.farm_id}`, { replace: true })
          })
        }
      >
        {t('invite.join')}
      </Button>
    </>
  )
}
