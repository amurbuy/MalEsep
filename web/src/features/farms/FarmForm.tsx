import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/Field'
import { FormError } from '@/components/FormError'
import { Button } from '@/components/ui/button'
import { useForm } from '@/lib/useForm'
import { collapseSpaces, validateRequired } from '@/lib/validation'
import type { FarmDetails } from './api'

const VALIDATORS = { name: validateRequired, region: () => undefined }

type FarmFormProps = {
  initial?: FarmDetails
  submitLabel: string
  onSubmit: (details: FarmDetails) => Promise<void>
  onChange?: () => void
  children?: ReactNode
}

export function FarmForm({ initial, submitLabel, onSubmit, onChange, children }: FarmFormProps) {
  const { t } = useTranslation()
  const form = useForm(VALIDATORS, ({ name, region }) =>
    onSubmit({ name: collapseSpaces(name), region: collapseSpaces(region) || null }),
  )
  return (
    <form
      noValidate
      onSubmit={(event) => void form.onSubmit(event)}
      onChange={onChange}
      className="flex max-w-md flex-col gap-5"
    >
      <FormError error={form.formError} />
      <Field
        {...form.field('name')}
        label={t('farms.name')}
        defaultValue={initial?.name}
        autoComplete="off"
        maxLength={100}
        required
      />
      <Field
        {...form.field('region')}
        label={t('farms.region')}
        hint={t('common.optional')}
        defaultValue={initial?.region ?? ''}
        autoComplete="address-level1"
        maxLength={100}
      />
      <Button type="submit" disabled={form.pending}>
        {submitLabel}
      </Button>
      {children}
    </form>
  )
}
