import {
  useId,
  type ChangeEvent,
  type ClipboardEvent,
  type ComponentProps,
  type KeyboardEvent,
} from 'react'
import { ChevronIcon } from '@/components/ui/icons'
import { cn } from '@/utils/cn'
import {
  sanitizeNumericInput,
  type NumericInputMode,
} from '@/utils/numericInput'

const fieldClassName =
  'h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[color-mix(in_srgb,var(--ui-surface)_80%,transparent)]'

const selectFieldClassName =
  'h-10 w-full appearance-none rounded-xl border border-line bg-surface ps-3 pe-10 text-sm text-ink outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[color-mix(in_srgb,var(--ui-surface)_80%,transparent)]'

type InputProps = ComponentProps<'input'> & {
  label: string
  error?: string
  hint?: string
  /**
   * Restrict typing to numbers.
   * `decimal` = digits + one `.` (amount, price, VAT, fees).
   * `signed-decimal` = optional leading `-` + decimal (credits / surcharges).
   * `integer` = digits only (counts, mileage).
   * Also inferred from `inputMode` / `type="number"` when omitted.
   */
  numeric?: NumericInputMode
  /**
   * When false, keep the typed or pasted text unchanged.
   * Validation then rejects unsupported decimals or signs instead of rewriting the value.
   */
  sanitizeNumeric?: boolean
}

function resolveNumericMode(
  numeric: NumericInputMode | undefined,
  inputMode: ComponentProps<'input'>['inputMode'],
  type: ComponentProps<'input'>['type'],
): NumericInputMode | undefined {
  if (numeric) return numeric
  if (inputMode === 'numeric') return 'integer'
  if (inputMode === 'decimal' || type === 'number') return 'decimal'
  return undefined
}

export function Input({
  label,
  error,
  hint,
  id,
  className,
  numeric,
  sanitizeNumeric = true,
  inputMode,
  type,
  onChange,
  onKeyDown,
  onPaste,
  ...props
}: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = error ? `${inputId}-error` : undefined
  const hintId = hint && !error ? `${inputId}-hint` : undefined
  const mode = sanitizeNumeric ? resolveNumericMode(numeric, inputMode, type) : undefined
  const resolvedInputMode =
    inputMode ??
    (mode === 'integer' ? 'numeric' : mode === 'decimal' || mode === 'signed-decimal' ? 'decimal' : undefined)
  // Prefer text for numeric fields so browsers cannot inject e / + / - via type=number.
  const resolvedType = mode ? 'text' : type

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (mode) {
      const next = sanitizeNumericInput(event.target.value, mode)
      if (next !== event.target.value) event.target.value = next
    }
    onChange?.(event)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (mode) {
      const allowedControl = [
        'Backspace',
        'Delete',
        'Tab',
        'Escape',
        'Enter',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
      ]
      if (event.ctrlKey || event.metaKey || event.altKey || allowedControl.includes(event.key)) {
        onKeyDown?.(event)
        return
      }
      if (mode === 'integer') {
        if (!/^\d$/.test(event.key)) {
          event.preventDefault()
          onKeyDown?.(event)
          return
        }
      } else {
        const value = event.currentTarget.value
        const selectionStart = event.currentTarget.selectionStart ?? 0
        const isDigit = /^\d$/.test(event.key)
        const isDot = event.key === '.' || event.key === ','
        const isMinus =
          mode === 'signed-decimal' &&
          event.key === '-' &&
          selectionStart === 0 &&
          !value.includes('-')
        if (!isDigit && !isMinus && !(isDot && !value.replace('-', '').includes('.'))) {
          event.preventDefault()
          onKeyDown?.(event)
          return
        }
        // Normalize comma to nothing here; paste/change sanitizers keep `.` only.
        if (event.key === ',') {
          event.preventDefault()
          onKeyDown?.(event)
          return
        }
      }
    }
    onKeyDown?.(event)
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (mode) {
      event.preventDefault()
      const pasted = event.clipboardData.getData('text')
      const next = sanitizeNumericInput(pasted, mode)
      const target = event.currentTarget
      const start = target.selectionStart ?? target.value.length
      const end = target.selectionEnd ?? target.value.length
      const merged = sanitizeNumericInput(
        `${target.value.slice(0, start)}${next}${target.value.slice(end)}`,
        mode,
      )
      target.value = merged
      const caret = Math.min(start + next.length, merged.length)
      target.setSelectionRange(caret, caret)
      onChange?.({
        ...event,
        target,
        currentTarget: target,
      } as ChangeEvent<HTMLInputElement>)
      onPaste?.(event)
      return
    }
    onPaste?.(event)
  }

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-ink text-sm font-medium">
        {label}
        {props.required ? <span className="text-danger ms-1">*</span> : null}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId ?? hintId}
        {...props}
        inputMode={resolvedInputMode}
        type={resolvedType}
        className={cn(
          fieldClassName,
          error && 'border-danger focus-visible:border-danger',
          className,
        )}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
      {error ? (
        <p id={errorId} className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      {hint && !error ? (
        <p id={hintId} className="text-muted text-sm">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

type SelectOption = {
  value: string
  label: string
  disabled?: boolean
}

type SelectProps = Omit<ComponentProps<'select'>, 'children'> & {
  label?: string
  error?: string
  options: readonly SelectOption[]
}

export function Select({ label, error, options, id, className, ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const errorId = error ? `${selectId}-error` : undefined

  return (
    <div className="grid gap-1.5">
      {label ? (
        <label htmlFor={selectId} className="text-ink text-sm font-medium">
          {label}
          {props.required ? <span className="text-danger ms-1">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(selectFieldClassName, error && 'border-danger', className)}
          {...props}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronIcon
          aria-hidden
          className="text-muted pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 rotate-90"
        />
      </div>
      {error ? (
        <p id={errorId} className="text-danger text-sm">
          {error}
        </p>
      ) : null}
    </div>
  )
}
