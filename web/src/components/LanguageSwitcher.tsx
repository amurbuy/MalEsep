import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { SUPPORTED_LANGUAGES } from '@/i18n'

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()

  return (
    <div role="group" aria-label={t('language.label')} className="flex gap-2">
      {SUPPORTED_LANGUAGES.map((lng) => {
        const active = i18n.resolvedLanguage === lng
        return (
          <Button
            key={lng}
            variant={active ? 'default' : 'outline'}
            aria-pressed={active}
            onClick={() => void i18n.changeLanguage(lng)}
          >
            {t(`language.${lng}`)}
          </Button>
        )
      })}
    </div>
  )
}
