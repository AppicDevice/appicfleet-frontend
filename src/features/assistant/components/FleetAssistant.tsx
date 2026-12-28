import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { CloseIcon, SparklesIcon } from '@/components/ui/icons'
import {
  useFleetAssistantChatMutation,
  useGetFleetAssistantStatusQuery,
} from '@/features/assistant/api/assistantApi'
import type { FleetAssistantPendingWrite } from '@/features/assistant/schemas/fleetAssistant.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { cn } from '@/utils/cn'

type ChatMessage = { role: 'user' | 'assistant'; content: string }

const SUGGESTION_KEYS = [
  'assistant.suggestIssues',
  'assistant.suggestOverdue',
  'assistant.suggestFines',
  'assistant.suggestAccounting',
  'assistant.suggestPayroll',
] as const

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    return <span key={index}>{part}</span>
  })
}

function AssistantMessage({ content }: { content: string }) {
  const blocks = content.split('\n')
  return (
    <div className="text-ink grid gap-1.5 text-sm leading-6">
      {blocks.map((line, index) => {
        const bullet = line.match(/^\s*[-*]\s+(.*)$/)
        if (bullet) {
          return (
            <div key={index} className="flex gap-2 ps-1">
              <span className="text-muted">•</span>
              <span>{renderInline(bullet[1] ?? '')}</span>
            </div>
          )
        }
        if (!line.trim()) return <div key={index} className="h-2" />
        return <p key={index}>{renderInline(line)}</p>
      })}
    </div>
  )
}

export function FleetAssistant() {
  const { t, tm, locale } = useTranslation()
  const scope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [pendingWrite, setPendingWrite] = useState<FleetAssistantPendingWrite | null>(null)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const status = useGetFleetAssistantStatusQuery(undefined, { skip: !open })
  const [chat, chatState] = useFleetAssistantChatMutation()

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, pendingWrite, open])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const blocked = scope.needsOrganization
  const busy = chatState.isLoading
  const disabled = busy || blocked || status.data?.configured === false

  async function send(content: string, confirmWrite?: FleetAssistantPendingWrite) {
    const text = content.trim()
    if (!text || busy || blocked) return
    const nextMessages = confirmWrite
      ? messages
      : [...messages, { role: 'user' as const, content: text }].slice(-20)
    if (!confirmWrite) {
      setMessages(nextMessages)
      setDraft('')
      setPendingWrite(null)
    }
    setError(null)
    try {
      const result = await chat({
        locale: locale === 'ar' ? 'ar' : 'en',
        messages: nextMessages,
        confirmWrite: confirmWrite
          ? { name: confirmWrite.name, arguments: confirmWrite.arguments }
          : undefined,
      }).unwrap()
      setMessages((current) => [...current, { role: 'assistant', content: result.reply }].slice(-20))
      setPendingWrite(result.pendingWrite)
    } catch (caught) {
      setError(tm(normalizeApiError(caught).message) ?? t('assistant.loadError'))
    }
  }

  return (
    <div className="pointer-events-none fixed end-4 bottom-4 z-[var(--z-modal)] flex flex-col items-end gap-3">
      {open ? (
        <section
          className="border-line bg-surface pointer-events-auto flex h-[min(40rem,calc(100svh-6.5rem))] w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border shadow-modal"
          aria-label={t('assistant.title')}
        >
          <header className="border-line flex items-center gap-3 border-b px-4 py-3">
            <span className="bg-brand/10 text-brand grid size-9 place-items-center rounded-full">
              <SparklesIcon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-ink truncate text-sm font-semibold">{t('assistant.title')}</h2>
              <p className="text-muted truncate text-xs">{t('assistant.subtitle')}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('common.close')}
              onClick={() => setOpen(false)}
            >
              <CloseIcon className="size-4" />
            </Button>
          </header>

          <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            {status.data && !status.data.configured ? (
              <Alert tone="warning">{t('assistant.notConfigured')}</Alert>
            ) : null}
            {blocked ? <Alert tone="info">{t('organizations.workingScope.required')}</Alert> : null}
            {messages.length === 0 ? (
              <div className="grid gap-3 pt-6">
                <p className="text-ink text-center text-lg font-semibold">{t('assistant.title')}</p>
                <p className="text-muted text-center text-sm">{t('assistant.welcome')}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTION_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="border-line bg-canvas text-ink hover:bg-control rounded-full border px-3 py-1.5 text-start text-xs"
                      onClick={() => void send(t(key))}
                      disabled={disabled}
                    >
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map((message, index) =>
              message.role === 'user' ? (
                <div
                  key={`${message.role}-${index}`}
                  className="bg-control text-ink ms-auto max-w-[85%] rounded-3xl px-4 py-2.5 text-sm whitespace-pre-wrap"
                >
                  {message.content}
                </div>
              ) : (
                <div key={`${message.role}-${index}`} className="flex gap-3">
                  <span className="bg-brand/10 text-brand mt-0.5 grid size-7 shrink-0 place-items-center rounded-full">
                    <SparklesIcon className="size-3.5" />
                  </span>
                  <AssistantMessage content={message.content} />
                </div>
              ),
            )}
            {pendingWrite ? (
              <div className="border-line bg-canvas ms-10 grid gap-2 rounded-xl border p-3">
                <p className="text-ink text-sm font-medium">{t('assistant.confirmTitle')}</p>
                <p className="text-muted text-sm">{pendingWrite.summary}</p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() => void send(t('assistant.confirmAction'), pendingWrite)}
                  >
                    {t('assistant.confirm')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setPendingWrite(null)}
                  >
                    {t('common.cancel')}
                  </Button>
                </div>
              </div>
            ) : null}
            {busy ? <p className="text-muted ms-10 text-xs">{t('assistant.thinking')}</p> : null}
            {error ? <Alert tone="danger">{error}</Alert> : null}
          </div>

          <form
            className="px-3 pb-3"
            onSubmit={(event) => {
              event.preventDefault()
              void send(draft)
            }}
          >
            <label className="sr-only" htmlFor="fleet-assistant-input">
              {t('assistant.placeholder')}
            </label>
            <div className="border-line bg-canvas flex items-end gap-2 rounded-[28px] border px-3 py-2 shadow-sm">
              <textarea
                id="fleet-assistant-input"
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void send(draft)
                  }
                }}
                placeholder={t('assistant.placeholder')}
                disabled={disabled}
                className="text-ink placeholder:text-muted max-h-28 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm outline-none"
              />
              <button
                type="submit"
                aria-label={t('assistant.send')}
                disabled={!draft.trim() || disabled}
                className={cn(
                  'mb-0.5 grid size-8 shrink-0 place-items-center rounded-full',
                  draft.trim() && !disabled
                    ? 'bg-ink text-surface'
                    : 'bg-control text-muted',
                )}
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden="true">
                  <path
                    d="M12 19V5M12 5l-6 6M12 5l6 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        className="bg-brand text-brand-contrast pointer-events-auto grid size-14 place-items-center rounded-full shadow-brand"
        aria-label={open ? t('assistant.close') : t('assistant.open')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <CloseIcon className="size-5" /> : <SparklesIcon className="size-5" />}
      </button>
    </div>
  )
}
