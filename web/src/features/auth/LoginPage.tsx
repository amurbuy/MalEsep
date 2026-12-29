import { useTranslation } from 'react-i18next'

import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { login } from './api'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { FormError } from './FormError'
import { GoogleButton } from './GoogleButton'
import { useAuthForm } from './useAuthForm'
import { validateExistingPassword, validatePhone } from './validation'

const VALIDATORS = { phone: validatePhone, password: validateExistingPassword }

export function LoginPage() {
  const { t } = useTranslation()
  const { field, formError, setFormError, pending, onSubmit } = useAuthForm(VALIDATORS, login)

  return (
    <AuthLayout
      title={t('auth.login.title')}
      footer={
        <>
          {t('auth.login.noAccount')}
          <AuthLink to="/register">{t('auth.register.title')}</AuthLink>
        </>
      }
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        <FormError error={formError} />
        <Field
          {...field('phone')}
          label={t('auth.phone')}
          hint={t('auth.phoneHint')}
          type="tel"
          autoComplete="username"
          enterKeyHint="next"
          required
        />
        <Field
          {...field('password')}
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          enterKeyHint="go"
          required
        />
        <Button type="submit" disabled={pending}>
          {pending ? t('auth.login.pending') : t('auth.login.submit')}
        </Button>
      </form>
      <GoogleButton onError={setFormError} />
    </AuthLayout>
  )
}
