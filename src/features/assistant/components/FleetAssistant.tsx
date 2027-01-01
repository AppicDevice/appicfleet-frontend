import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { CloseIcon, SparklesIcon } from '@/components/ui/icons'
import {
  useFleetAssistantChatMutation,
  useGetFleetAssistantStatusQuery,
} from '@/features/assistant/api/assistantApi'
import { AssistantChatForm } from '@/features/assistant/components/AssistantChatForm'
import type {
  FleetAssistantPendingForm,
  FleetAssistantPendingWrite,
} from '@/features/assistant/schemas/fleetAssistant.schema'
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

function visibleAssistantFields(
  form: FleetAssistantPendingForm,
  values: Record<string, string>,
) {
  if (form.name !== 'create_contract' || !form.fieldSets) return form.fields
  const type = values.type?.trim()
  if (!type) return form.fields.filter((field) => field.name === 'type')
  return form.fieldSets[type] ?? form.fields
}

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
  const [pendingForm, setPendingForm] = useState<FleetAssistantPendingForm | null>(null)
  const [lastForm, setLastForm] = useState<FleetAssistantPendingForm | null>(null)
  const [formValues, setFormValues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const status = useGetFleetAssistantStatusQuery(undefined, { skip: !open })
  const [chat, chatState] = useFleetAssistantChatMutation()

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, pendingWrite, pendingForm, open])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const blocked = scope.needsOrganization
  const busy = chatState.isLoading
  const disabled = busy || blocked || status.data?.configured === false

  function formFieldList(form: FleetAssistantPendingForm) {
    const fields = [...form.fields]
    if (form.fieldSets) {
      for (const set of Object.values(form.fieldSets)) fields.push(...set)
    }
    const seen = new Set<string>()
    return fields.filter((field) => {
      if (seen.has(field.name)) return false
      seen.add(field.name)
      return true
    })
  }

  function valuesFromForm(form: FleetAssistantPendingForm) {
    const next: Record<string, string> = {}
    for (const field of formFieldList(form)) next[field.name] = form.values[field.name] ?? ''
    return next
  }

  function restoreFormValues(form: FleetAssistantPendingForm, args: Record<string, unknown>) {
    const next = valuesFromForm(form)
    for (const field of formFieldList(form)) {
      const raw = args[field.name]
      if (raw === undefined || raw === null) continue
      if (field.type === 'datetime' && typeof raw === 'string' && raw.includes('T')) {
        const wall = raw.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/)
        next[field.name] = wall?.[1] ?? raw.slice(0, 16)
        continue
      }
      next[field.name] = Array.isArray(raw) ? raw.join(', ') : String(raw)
    }
    const lines = args.lines
    if (Array.isArray(lines) && lines[0] && typeof lines[0] === 'object') {
      const line = lines[0] as Record<string, unknown>
      if (line.description !== undefined) next.lineDescription = String(line.description)
      if (line.quantity !== undefined) next.lineQuantity = String(line.quantity)
      if (line.unitPrice !== undefined) next.lineUnitPrice = String(line.unitPrice)
    }
    return next
  }

  async function send(
    content: string,
    extra?: {
      confirmWrite?: FleetAssistantPendingWrite
      submitForm?: { name: FleetAssistantPendingForm['name']; values: Record<string, string> }
    },
  ) {
    const text = content.trim()
    if (!text || busy || blocked) return
    const keepHistory = Boolean(extra?.confirmWrite || extra?.submitForm)
    const nextMessages = keepHistory
      ? extra?.submitForm
        ? [...messages, { role: 'user' as const, content: text }]
        : messages
      : [...messages, { role: 'user' as const, content: text }]
    if (!keepHistory || extra?.submitForm) {
      setMessages(nextMessages)
      setDraft('')
      setPendingWrite(null)
      setPendingForm(null)
    }
    setError(null)
    try {
      const result = await chat({
        locale: locale === 'ar' ? 'ar' : 'en',
        messages: nextMessages,
        confirmWrite: extra?.confirmWrite
          ? { name: extra.confirmWrite.name, arguments: extra.confirmWrite.arguments }
          : undefined,
        submitForm: extra?.submitForm,
      }).unwrap()
      setMessages((current) => [...current, { role: 'assistant', content: result.reply }])
      setPendingWrite(result.pendingWrite)
      setPendingForm(result.pendingForm)
      if (result.pendingForm) {
        setLastForm(result.pendingForm)
        setFormValues(valuesFromForm(result.pendingForm))
      }
    } catch (caught) {
      setError(tm(normalizeApiError(caught).message) ?? t('assistant.loadError'))
    }
  }

  function submitCurrentForm() {
    if (!pendingForm || busy || blocked) return
    const fields = visibleAssistantFields(pendingForm, formValues)
    const missing = fields.find((field) => field.required && !formValues[field.name]?.trim())
    if (missing) {
      setError(t('assistant.formRequired'))
      return
    }
    const values: Record<string, string> = {}
    for (const field of fields) values[field.name] = formValues[field.name] ?? ''
    void send(t('assistant.formSubmitted'), {
      submitForm: { name: pendingForm.name, values },
    })
  }

  return (
    <div className="pointer-events-none fixed end-4 bottom-4 z-[var(--z-modal)] flex flex-col items-end gap-3">
      {open ? (
        <section
          className="border-line bg-surface pointer-events-auto flex h-[min(40rem,calc(100svh-6.5rem))] w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border shadow-modal"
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
            {pendingForm && !pendingWrite ? (
              <AssistantChatForm
                form={{
                  ...pendingForm,
                  fields: visibleAssistantFields(pendingForm, formValues),
                  title:
                    pendingForm.name === 'create_contract' && formValues.type
                      ? `${pendingForm.title} · ${tm(`assistant.fields.${formValues.type}`) ?? formValues.type.replace(/_/g, ' ')}`
                      : pendingForm.title,
                }}
                values={formValues}
                disabled={disabled}
                onChange={(name, value) =>
                  setFormValues((current) => {
                    const next = { ...current, [name]: value }
                    if (pendingForm.name === 'create_contract' && name === 'type' && current.type !== value) {
                      next.customerId = ''
                      next.vehicleId = ''
                    }
                    return next
                  })
                }
                onSubmit={submitCurrentForm}
                onCancel={() => setPendingForm(null)}
              />
            ) : null}
            {pendingWrite ? (
              <div className="border-line bg-canvas ms-10 grid gap-2 rounded-xl border p-3">
                <p className="text-ink text-sm font-medium">
                  {pendingWrite.name.startsWith('create_')
                    ? t('assistant.confirmCreateTitle')
                    : t('assistant.confirmTitle')}
                </p>
                <p className="text-muted text-sm whitespace-pre-wrap">{pendingWrite.summary}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() => void send(t('assistant.confirmAction'), { confirmWrite: pendingWrite })}
                  >
                    {pendingWrite.name.startsWith('create_')
                      ? t('assistant.confirmCreate')
                      : t('assistant.confirm')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      const form = pendingForm ?? lastForm
                      if (form && form.name === pendingWrite.name) {
                        setPendingForm(form)
                        setFormValues(restoreFormValues(form, pendingWrite.arguments))
                        setPendingWrite(null)
                        return
                      }
                      setDraft(t('assistant.editDraft'))
                      setPendingWrite(null)
                      inputRef.current?.focus()
                    }}
                  >
                    {t('assistant.edit')}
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
