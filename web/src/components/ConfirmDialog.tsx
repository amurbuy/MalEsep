import { useTranslation } from 'react-i18next'

import { useAction } from '@/lib/useAction'
import { Dialog } from './Dialog'
import { FormError } from './FormError'
import { Button } from './ui/button'

type ConfirmDialogProps = {
  title: string
  text: string
  action: string
  onConfirm: () => Promise<unknown>
  onCancel: () => void
  onClose: () => void
}

/** Second step before something that is hard to undo. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { title, text, action, onConfirm, onCancel, onClose } = props
  const { t } = useTranslation()
  const { pending, error, run } = useAction()
  return (
    // Locked while the request runs: closing now would look like it was cancelled.
    <Dialog title={title} locked={pending} onClose={onClose}>
      <p className="break-words">{text}</p>
      <FormError error={error} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" data-autofocus disabled={pending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="destructive"
          disabled={pending}
          onClick={(event) => {
            // A double click on the previous step must not confirm by accident.
            if (event.detail <= 1) void run(onConfirm)
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  )
}
