import type { KeyboardEvent } from 'react'
import carMapPng from '@/images/car-map.png'
import {
  DAMAGE_HOTSPOTS,
  DAMAGE_VIEWBOX,
  type DamagePartType,
} from '@/features/contracts/constants/damageParts'
import { cn } from '@/utils/cn'

export function DamageCarDiagram({
  selectedPart,
  markedParts,
  onSelectPart,
}: {
  selectedPart?: DamagePartType
  markedParts?: DamagePartType[]
  onSelectPart: (part: DamagePartType) => void
}) {
  const marked = new Set(markedParts ?? [])

  return (
    <div className="border-line bg-surface relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border">
      <img
        src={carMapPng}
        alt=""
        width={DAMAGE_VIEWBOX.width}
        height={DAMAGE_VIEWBOX.height}
        className="pointer-events-none block h-auto w-full select-none"
        draggable={false}
      />
      {/* Pixel-aligned with car-map.png (828×513, front = left). */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${DAMAGE_VIEWBOX.width} ${DAMAGE_VIEWBOX.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Vehicle damage diagram"
      >
        {DAMAGE_HOTSPOTS.map((spot) => {
          const isSelected = selectedPart === spot.partType
          const isMarked = marked.has(spot.partType)
          const className = cn(
            'cursor-pointer transition-[fill,stroke] focus:outline-none',
            isSelected
              ? 'fill-brand/30 stroke-brand stroke-2'
              : isMarked
                ? 'fill-danger/20 stroke-danger/80 stroke-2'
                : 'fill-transparent stroke-transparent hover:fill-brand/20 hover:stroke-brand/60 hover:stroke-[1.5]',
          )
          const common = {
            key: spot.partType,
            className,
            tabIndex: 0,
            role: 'button' as const,
            'aria-label': spot.partType,
            onClick: () => onSelectPart(spot.partType),
            onKeyDown: (event: KeyboardEvent<SVGElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelectPart(spot.partType)
              }
            },
          }

          if (spot.shape === 'circle') {
            return (
              <ellipse
                {...common}
                cx={spot.x + spot.width / 2}
                cy={spot.y + spot.height / 2}
                rx={spot.width / 2}
                ry={spot.height / 2}
              />
            )
          }

          return (
            <rect
              {...common}
              x={spot.x}
              y={spot.y}
              width={spot.width}
              height={spot.height}
              rx={6}
              ry={6}
            />
          )
        })}
      </svg>
    </div>
  )
}
