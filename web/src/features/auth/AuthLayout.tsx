import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Brand } from '@/components/Brand'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { SteppeScene } from '@/components/SteppeScene'
import { usePageTitle } from '@/lib/usePageTitle'

type AuthLayoutProps = { title: string; children: ReactNode; footer: ReactNode }

/** Phone: scene as a band above the form. Desktop: scene fills the left half. */
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  const { t } = useTranslation()
  usePageTitle(title)

  return (
    <div className="grid min-h-svh grid-rows-[auto_1fr] lg:grid-cols-[6fr_5fr] lg:grid-rows-1">
      <div className="relative h-36 lg:h-auto">
        <SteppeScene className="absolute inset-0 size-full" />
        <p className="absolute top-24 left-12 hidden max-w-md text-5xl leading-[1.08] font-medium tracking-[-0.02em] text-balance text-[#1d3a2a] lg:block">
          {t('auth.pitch')}
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col px-4 pb-8 lg:px-8">
        <header className="flex items-center justify-between py-3 lg:py-6">
          <Brand />
          <LanguageSwitcher />
        </header>
        <main className="flex flex-col gap-6 pt-4 lg:my-auto lg:py-8">
          <h1 className="text-3xl leading-tight font-medium">{title}</h1>
          {children}
          <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">{footer}</p>
        </main>
      </div>
    </div>
  )
}
