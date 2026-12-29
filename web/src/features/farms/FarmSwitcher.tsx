import { Check, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Dialog } from '@/components/Dialog'
import { Button } from '@/components/ui/button'
import type { Me } from '@/features/auth/api'

type FarmSwitcherProps = { memberships: Me['memberships']; currentId?: string }

export function FarmSwitcher({ memberships, currentId }: FarmSwitcherProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const current = memberships.find((membership) => membership.farm_id === currentId)

  return (
    <>
      <Button
        variant="ghost"
        aria-haspopup="dialog"
        className="-mr-3 min-w-0 shrink px-3"
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{current?.farm_name ?? t('farms.title')}</span>
        <ChevronDown aria-hidden className="size-4.5 text-muted-foreground" strokeWidth={1.5} />
      </Button>
      {open && (
        <Dialog title={t('farms.title')} onClose={close}>
          <ul className="-mx-2 flex flex-col">
            {memberships.map(({ farm_id, farm_name, role }) => (
              <li key={farm_id}>
                <Link
                  to={`/farms/${farm_id}`}
                  onClick={close}
                  aria-current={farm_id === currentId ? 'page' : undefined}
                  className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{farm_name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t(`roles.${role}`)}
                    </span>
                  </span>
                  {farm_id === currentId && (
                    <Check aria-hidden size={18} strokeWidth={1.5} className="text-primary" />
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-3 border-t pt-5">
            <Button asChild variant="outline">
              <Link to="/farms/new" onClick={close}>
                {t('farms.create')}
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/invite" onClick={close}>
                {t('invite.enterCode')}
              </Link>
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
