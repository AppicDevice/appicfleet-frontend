import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from '@/components/ui/icons'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

type ToastTone = 'danger' | 'success' | 'info'

type ToastInput = {
  title?: string
  message: string
  tone?: ToastTone
}

type ToastItem = ToastInput & {
  id: string
  tone: ToastTone
}

type ToastContextValue = {
  showToast: (toast: ToastInput) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TOAST_MS = 6000

const tones: Record<ToastTone, string> = {
  danger: 'border-danger/30 bg-danger-soft text-danger',
  success: 'border-success/30 bg-success-soft text-success',
  info: 'border-info/30 bg-info-soft text-info',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback(
    (toast: ToastInput) => {
      const id = crypto.randomUUID()
      setToasts((current) => [...current, { ...toast, id, tone: toast.tone ?? 'danger' }])
      window.setTimeout(() => dismissToast(id), TOAST_MS)
    },
    [dismissToast],
  )

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return context
}

function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}) {
  const { t } = useTranslation()
  if (toasts.length === 0 || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="pointer-events-none fixed end-4 bottom-4 z-[var(--z-toast)] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'danger' ? 'alert' : 'status'}
          className={cn(
            'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border px-3 py-2 shadow-md',
            tones[toast.tone],
          )}
        >
          <div className="min-w-0 flex-1 text-sm">
            {toast.title ? <p className="font-medium">{toast.title}</p> : null}
            <p className={cn('whitespace-pre-line', toast.title ? 'mt-0.5' : undefined)}>{toast.message}</p>
          </div>
          <button
            type="button"
            className="rounded-sm p-0.5 opacity-80 hover:opacity-100"
            aria-label={t('common.close')}
            onClick={() => onDismiss(toast.id)}
          >
            <CloseIcon className="size-4" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}
