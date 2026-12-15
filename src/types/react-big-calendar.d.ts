declare module 'react-big-calendar' {
  import type { ComponentType, CSSProperties, ReactNode } from 'react'

  export type View = 'month' | 'week' | 'work_week' | 'day' | 'agenda'
  export const Views: {
    MONTH: 'month'
    WEEK: 'week'
    WORK_WEEK: 'work_week'
    DAY: 'day'
    AGENDA: 'agenda'
  }

  export type DateLocalizer = {
    format: (value: Date, format: string, culture?: string) => string
    formats: Record<string, unknown>
  }

  export function dateFnsLocalizer(config: {
    format: (...args: never[]) => string
    parse: (...args: never[]) => Date
    startOfWeek: (...args: never[]) => Date
    getDay: (...args: never[]) => number
    locales: Record<string, unknown>
  }): DateLocalizer

  export type Event = {
    title?: ReactNode
    start: Date
    end: Date
    allDay?: boolean
    resource?: unknown
  }

  export type CalendarProps<TEvent extends object = Event> = {
    localizer: DateLocalizer
    events?: TEvent[]
    date?: Date
    view?: View
    views?: View[] | Record<string, boolean | ComponentType>
    defaultView?: View
    length?: number
    toolbar?: boolean
    popup?: boolean
    popupOffset?: number | { x?: number; y?: number }
    showAllEvents?: boolean
    selectable?: boolean
    style?: CSSProperties
    className?: string
    culture?: string
    startAccessor?: keyof TEvent | ((event: TEvent) => Date)
    endAccessor?: keyof TEvent | ((event: TEvent) => Date)
    titleAccessor?: keyof TEvent | ((event: TEvent) => ReactNode)
    tooltipAccessor?: keyof TEvent | ((event: TEvent) => string)
    onNavigate?: (date: Date, view?: View) => void
    onView?: (view: View) => void
    onSelectEvent?: (event: TEvent) => void
    onSelectSlot?: (slot: { start: Date; end: Date; action: string }) => void
    eventPropGetter?: (event: TEvent) => { className?: string; style?: CSSProperties }
    components?: {
      event?: ComponentType<{ event: TEvent }>
      toolbar?: ComponentType<unknown>
    }
    formats?: Record<string, unknown>
    messages?: Record<string, string | ((...args: never[]) => string)>
  }

  export const Calendar: ComponentType<CalendarProps>
}
