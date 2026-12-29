import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { useForm } from '@/lib/useForm'
import { usePageTitle } from '@/lib/usePageTitle'

/** Accepts "k7mq-3xpa", "K7MQ 3XPA" and a whole pasted link. */
function readCode(value: string): string {
  const code = value.trim().replace(/^.*\/invite\//, '')
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

const VALIDATORS = {
  code: (value: string) => (readCode(value).length === 8 ? undefined : 'errors.invalid_code'),
}

export function EnterCodePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  usePageTitle(t('invite.enterCode'))
  const form = useForm(VALIDATORS, async ({ code }) => navigate(`/invite/${readCode(code)}`))

  return (
    <>
      <h1 className="text-3xl leading-tight font-medium">{t('invite.enterCode')}</h1>
      <form
        noValidate
        onSubmit={(event) => void form.onSubmit(event)}
        className="flex max-w-md flex-col gap-5"
      >
        <Field
          {...form.field('code')}
          label={t('invite.code')}
          hint={t('invite.codeHint')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
        <Button type="submit">{t('invite.next')}</Button>
      </form>
    </>
  )
}
