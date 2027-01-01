import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import type { FleetAssistantPendingForm } from '@/features/assistant/schemas/fleetAssistant.schema'
import { useTranslation } from '@/i18n'

type AssistantChatFormProps = {
  form: FleetAssistantPendingForm
  values: Record<string, string>
  disabled?: boolean
  onChange: (name: string, value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

function inputType(type: FleetAssistantPendingForm['fields'][number]['type']) {
  if (type === 'email') return 'email'
  if (type === 'phone') return 'tel'
  if (type === 'datetime') return 'datetime-local'
  return 'text'
}

function numericMode(name: string, type: FleetAssistantPendingForm['fields'][number]['type']) {
  if (['year', 'seatingCapacity', 'mileageKm', 'lineQuantity'].includes(name)) return 'integer' as const
  if (type === 'number' || type === 'money') return 'decimal' as const
  return undefined
}

export function AssistantChatForm({
  form,
  values,
  disabled,
  onChange,
  onSubmit,
  onCancel,
}: AssistantChatFormProps) {
  const { t, tm } = useTranslation()

  function labeled(key: string, fallback: string) {
    const path = `assistant.fields.${key}`
    const translated = tm(path)
    return translated && translated !== path ? translated : fallback
  }

  return (
    <form
      className="border-line bg-canvas ms-10 grid gap-3 rounded-xl border p-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <p className="text-ink text-sm font-medium">
        {form.title || (form.name.startsWith('create_') ? t('assistant.formCreateTitle') : t('assistant.formUpdateTitle'))}
      </p>
      {form.error ? <p className="text-danger text-sm">{form.error}</p> : null}
      {form.fields.map((field) => {
        const label = labeled(field.name, field.label)
        const value = values[field.name] ?? ''
        if (field.type === 'multiselect') {
          const selected = new Set(
            value
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean),
          )
          return (
            <fieldset key={field.name} className="grid gap-2">
              <legend className="text-ink text-sm font-medium">{label}</legend>
              {field.hint ? <p className="text-muted text-xs">{field.hint}</p> : null}
              {(field.options ?? []).length === 0 ? (
                <p className="text-muted text-sm">{t('assistant.formNoAddons')}</p>
              ) : (
                (field.options ?? []).map((option) => (
                  <label key={option.value} className="text-ink flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.has(option.value)}
                      disabled={disabled}
                      onChange={() => {
                        const next = new Set(selected)
                        if (next.has(option.value)) next.delete(option.value)
                        else next.add(option.value)
                        onChange(field.name, [...next].join(', '))
                      }}
                    />
                    <span>{option.label}</span>
                  </label>
                ))
              )}
            </fieldset>
          )
        }
        if (field.type === 'select') {
          return (
            <Select
              key={field.name}
              label={label}
              required={field.required}
              value={value}
              disabled={disabled}
              options={(field.options ?? []).map((option) =>
                option.value === ''
                  ? { ...option, label: t('assistant.formChoose') }
                  : { ...option, label: labeled(option.value, option.label) },
              )}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
          )
        }
        if (field.type === 'textarea') {
          return (
            <Textarea
              key={field.name}
              label={label}
              required={field.required}
              value={value}
              disabled={disabled}
              hint={field.hint}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
          )
        }
        return (
          <Input
            key={field.name}
            label={label}
            required={field.required}
            type={inputType(field.type)}
            numeric={numericMode(field.name, field.type)}
            value={value}
            disabled={disabled}
            hint={field.hint}
            onChange={(event) => onChange(field.name, event.target.value)}
          />
        )
      })}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" type="submit" loading={disabled}>
          {t('assistant.formContinue')}
        </Button>
        <Button size="sm" type="button" variant="secondary" disabled={disabled} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}
