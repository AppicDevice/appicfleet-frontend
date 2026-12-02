const MIME_BY_EXTENSION: Record<string, 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
}

export const CONTRACT_OCR_MAX_BYTES = 5_000_000

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? name.slice(dot).toLowerCase() : ''
}

export function resolveCaptureMime(
  file: File,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  const declared = file.type.toLowerCase()
  if (
    declared === 'image/jpeg' ||
    declared === 'image/png' ||
    declared === 'image/webp' ||
    declared === 'application/pdf'
  ) {
    return declared
  }
  return MIME_BY_EXTENSION[extensionOf(file.name)] ?? null
}

export function readBlobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('read'))
    reader.readAsDataURL(blob)
  })
}

export function base64ToFile(
  contentBase64: string,
  filename: string,
  mimeType: string,
): File {
  const binary = atob(contentBase64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new File([bytes], filename, { type: mimeType })
}
