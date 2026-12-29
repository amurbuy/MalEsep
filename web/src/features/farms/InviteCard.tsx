import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { currentLanguage } from '@/i18n'
import type { Farm, Invite } from './api'

/** A ready invite: link to send, and the code to read out over the phone. */
export function InviteCard({ farm, invite }: { farm: Farm; invite: Invite }) {
  const { t } = useTranslation()
  const [copyState, setCopyState] = useState<'copied' | 'copyFailed'>()
  const expires = new Intl.DateTimeFormat(currentLanguage(), {
    day: 'numeric',
    month: 'long',
    timeZone: farm.timezone,
  }).format(new Date(invite.expires_at))

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.link)
      setCopyState('copied')
    } catch {
      setCopyState('copyFailed') // Blocked or plain http: the link can still be selected.
    }
  }

  function share() {
    const text = t('invite.shareText', { farm: farm.name })
    navigator.share({ text, url: invite.link }).catch(() => {
      // The user closed the share sheet.
    })
  }

  return (
    <>
      <div className="rounded-lg bg-muted px-4 py-5 text-center">
        <p className="text-sm text-muted-foreground">{t('invite.code')}</p>
        <p className="mt-1 text-3xl font-medium tracking-wider tabular-nums">
          {invite.code.slice(0, 4)} {invite.code.slice(4)}
        </p>
      </div>
      <Field
        label={t('invite.link')}
        value={invite.link}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="flex flex-col gap-3">
        <Button autoFocus onClick={() => void copy()}>
          {t('invite.copy')}
        </Button>
        {'share' in navigator && (
          <Button variant="outline" onClick={share}>
            {t('invite.share')}
          </Button>
        )}
        <p role="status" className="text-center text-sm empty:-mt-3">
          {copyState && t(`invite.${copyState}`)}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        {t('invite.expires', { role: t(`roles.${invite.role}`), date: expires })}
      </p>
    </>
  )
}
