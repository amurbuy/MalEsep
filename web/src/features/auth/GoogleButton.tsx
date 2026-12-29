import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { currentLanguage } from '@/i18n'
import { errorKey } from '@/lib/errorKey'
import { cn } from '@/lib/utils'
import { googleSignIn } from './api'
import { GOOGLE_CLIENT_ID, loadGoogle, setCredentialHandler } from './google'

type GoogleButtonProps = { onError: (key: string | undefined) => void }

/** Hidden when no client id is configured. Offline it is replaced by a short note. */
export function GoogleButton({ onError }: GoogleButtonProps) {
  const { t, i18n } = useTranslation()
  const container = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const language = i18n.resolvedLanguage

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let active = true
    setCredentialHandler((idToken) => {
      onError(undefined)
      googleSignIn({ id_token: idToken, lang: currentLanguage() }).catch((error: unknown) =>
        onError(errorKey(error)),
      )
    })
    const clientId = GOOGLE_CLIENT_ID
    const show = () =>
      loadGoogle(clientId).then(
        (google) => {
          const parent = container.current
          if (!active || !parent) return
          setFailed(false)
          parent.replaceChildren()
          google.renderButton(parent, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            width: Math.min(parent.clientWidth, 400),
            locale: language ?? 'kk',
          })
        },
        () => active && setFailed(true),
      )
    void show()
    window.addEventListener('online', show)
    return () => {
      active = false
      window.removeEventListener('online', show)
      setCredentialHandler(null)
    }
  }, [language, onError])

  if (!GOOGLE_CLIENT_ID) return null
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" />
      </div>
      {failed && <p className="text-sm text-muted-foreground">{t('auth.googleUnavailable')}</p>}
      <div
        ref={container}
        className={cn('flex h-11 justify-center overflow-y-clip', failed && 'invisible h-0')}
      />
    </div>
  )
}
