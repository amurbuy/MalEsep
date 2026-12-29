import { useTranslation } from 'react-i18next'

import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { currentLanguage } from '@/i18n'
import { register } from './api'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { FormError } from './FormError'
import { GoogleButton } from './GoogleButton'
import { useAuthForm } from './useAuthForm'
import { validateName, validateNewPassword, validatePhone } from './validation'

const VALIDATORS = { name: validateName, phone: validatePhone, password: validateNewPassword }

export function RegisterPage() {
  const { t } = useTranslation()
  const { field, formError, setFormError, pending, onSubmit } = useAuthForm(VALIDATORS, (values) =>
    register({ ...values, lang: currentLanguage() }),
  )

  return (
    <AuthLayout
      title={t('auth.register.title')}
      footer={
        <>
          {t('auth.register.haveAccount')}
          <AuthLink to="/login">{t('auth.login.submit')}</AuthLink>
        </>
      }
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        <FormError error={formError} />
        <Field
          {...field('name')}
          label={t('auth.name')}
          autoComplete="name"
          enterKeyHint="next"
          maxLength={100}
          required
        />
        <Field
          {...field('phone')}
          label={t('auth.phone')}
          hint={t('auth.phoneHint')}
          type="tel"
          autoComplete="tel"
          enterKeyHint="next"
          required
        />
        <Field
          {...field('password')}
          label={t('auth.password')}
          hint={t('auth.passwordHint')}
          type="password"
          autoComplete="new-password"
          enterKeyHint="go"
          maxLength={128}
          required
        />
        <Button type="submit" disabled={pending}>
          {pending ? t('auth.register.pending') : t('auth.register.submit')}
        </Button>
      </form>
      <GoogleButton onError={setFormError} />
    </AuthLayout>
  )
}
