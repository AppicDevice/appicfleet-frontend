/** Vehicle body parts that map to clickable regions on the damage diagram. */
export const DAMAGE_PART_TYPES = [
  'front_bumper',
  'rear_bumper',
  'bonnet',
  'boot',
  'roof',
  'windscreen_front',
  'windscreen_rear',
  'door_fl',
  'door_fr',
  'door_rl',
  'door_rr',
  'wing_fl',
  'wing_fr',
  'wing_rl',
  'wing_rr',
  'headlight_l',
  'headlight_r',
  'taillight_l',
  'taillight_r',
  'cap_fl',
  'cap_fr',
  'cap_rl',
  'cap_rr',
  'spare_kit',
] as const

export type DamagePartType = (typeof DAMAGE_PART_TYPES)[number]

export const DAMAGE_DIRECTIONS = ['in', 'out'] as const
export type DamageDirection = (typeof DAMAGE_DIRECTIONS)[number]

/**
 * Hotspots in car-map.png pixel space (828×513).
 * Orientation: vehicle front = left, rear = right.
 * Image top = vehicle right side; image bottom = vehicle left side.
 *
 * Larger panels first; precise parts (caps, lights, spare) last so they win clicks.
 */
export type DamageHotspot = {
  partType: DamagePartType
  x: number
  y: number
  width: number
  height: number
  shape?: 'rect' | 'circle'
}

export const DAMAGE_VIEWBOX = { width: 828, height: 513 } as const

export const DAMAGE_HOTSPOTS: DamageHotspot[] = [
  // --- body panels ---
  { partType: 'front_bumper', x: 11, y: 200, width: 42, height: 112 },
  { partType: 'bonnet', x: 101, y: 170, width: 132, height: 167 },
  { partType: 'windscreen_front', x: 245, y: 172, width: 47, height: 170 },
  { partType: 'roof', x: 295, y: 180, width: 270, height: 155 },
  { partType: 'windscreen_rear', x: 571, y: 179, width: 49, height: 168 },
  { partType: 'boot', x: 630, y: 173, width: 111, height: 183 },
  { partType: 'rear_bumper', x: 748, y: 175, width: 60, height: 175 },

  // Doors flank the roof (front half / rear half)
  { partType: 'door_fr', x: 254, y: 92, width: 150, height: 84 },
  { partType: 'door_rr', x: 426, y: 92, width: 167, height: 85 },
  { partType: 'door_fl', x: 254, y: 334, width: 150, height: 85 },
  { partType: 'door_rl', x: 421, y: 334, width: 167, height: 86 },

  // Wings flank bonnet (front) and boot (rear), clear of CAP circles
  { partType: 'wing_fr', x: 145, y: 115, width: 105, height: 52 },
  { partType: 'wing_fl', x: 145, y: 348, width: 105, height: 52 },
  { partType: 'wing_rr', x: 615, y: 115, width: 110, height: 52 },
  { partType: 'wing_rl', x: 605, y: 360, width: 110, height: 52 },

  // --- precise parts on top ---
  { partType: 'headlight_r', x: 50, y: 118, width: 40, height: 104 },
  { partType: 'headlight_l', x: 50, y: 280, width: 40, height: 104 },
  { partType: 'taillight_r', x: 758, y: 125, width: 31, height: 67 },
  { partType: 'taillight_l', x: 755, y: 342, width: 31, height: 67 },

  { partType: 'spare_kit', x: 649, y: 190, width: 78, height: 77, shape: 'circle' },

  { partType: 'cap_fr', x: 139, y: 21, width: 93, height: 93, shape: 'circle' },
  { partType: 'cap_fl', x: 139, y: 387, width: 93, height: 93, shape: 'circle' },
  { partType: 'cap_rr', x: 601, y: 21, width: 93, height: 93, shape: 'circle' },
  { partType: 'cap_rl', x: 594, y: 407, width: 94, height: 93, shape: 'circle' },
]
