import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type DialogProps = {
  title: string
  onClose: () => void
  /** Keeps the dialog open while a request is running. */
  locked?: boolean
  children: ReactNode
}

/**
 * Native modal dialog: a sheet at the bottom of a phone, a centered window on desktop.
 * Mounted means open. The browser handles focus, Esc and the back gesture.
 * Focus starts on the element marked data-autofocus (React's autoFocus runs too early here).
 */
export function Dialog({ title, onClose, locked = false, children }: DialogProps) {
  const { t } = useTranslation()
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog.close() // Before removal, so the browser returns focus to the opener.
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // "close" arrives late: ignore it if the dialog is open again (StrictMode remount).
      onClose={(event) => !event.currentTarget.open && onClose()}
      onCancel={(event) => locked && event.preventDefault()}
      {...{ closedby: locked ? 'none' : 'any' }}
      className="m-auto mb-0 max-h-[85svh] w-full max-w-full overflow-y-auto overscroll-contain rounded-t-2xl bg-card text-foreground backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/40 sm:mb-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="flex flex-col gap-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="min-w-0 pt-2 text-xl leading-snug font-medium break-words">
            {title}
          </h2>
          <button
            type="button"
            aria-label={t('common.close')}
            disabled={locked}
            onClick={() => ref.current?.close()}
            className="-mt-1 -mr-2 flex size-12 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <X aria-hidden size={18} strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
