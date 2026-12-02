import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useTranslation } from '@/i18n'

type Point = { x: number; y: number }

type Props = {
  open: boolean
  onClose: () => void
  onSave: (file: File) => void
}

function pointerPosition(
  canvas: HTMLCanvasElement,
  event: PointerEvent | React.PointerEvent<HTMLCanvasElement>,
): Point {
  const rect = canvas.getBoundingClientRect()
  const scaleX = canvas.width / rect.width
  const scaleY = canvas.height / rect.height
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  }
}

export function SignaturePadDialog({ open, onClose, onSave }: Props) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const lastPointRef = useRef<Point | null>(null)
  const [hasInk, setHasInk] = useState(false)
  const [error, setError] = useState<string>()

  const clearCanvas = () => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#111827'
    context.lineWidth = 2.5
    context.lineCap = 'round'
    context.lineJoin = 'round'
    setHasInk(false)
    setError(undefined)
  }

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => clearCanvas())
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  const startStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(event.pointerId)
    drawingRef.current = true
    lastPointRef.current = pointerPosition(canvas, event)
  }

  const moveStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || !drawingRef.current || !lastPointRef.current) return
    const next = pointerPosition(canvas, event)
    context.beginPath()
    context.moveTo(lastPointRef.current.x, lastPointRef.current.y)
    context.lineTo(next.x, next.y)
    context.stroke()
    lastPointRef.current = next
    setHasInk(true)
  }

  const endStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (canvas?.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId)
    }
    drawingRef.current = false
    lastPointRef.current = null
  }

  const onConfirm = async () => {
    const canvas = canvasRef.current
    if (!canvas || !hasInk) {
      setError(t('contracts.signaturePad.required'))
      return
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png', 1),
    )
    if (!blob) {
      setError(t('contracts.signaturePad.failed'))
      return
    }
    onSave(new File([blob], `signature-${Date.now()}.png`, { type: 'image/png' }))
    onClose()
  }

  return (
    <Modal
      open={open}
      size="medium"
      title={t('contracts.signaturePad.title')}
      description={t('contracts.signaturePad.description')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="border-line overflow-hidden rounded-xl border bg-white">
          <canvas
            ref={canvasRef}
            width={720}
            height={280}
            className="touch-none h-48 w-full cursor-crosshair sm:h-56"
            onPointerDown={startStroke}
            onPointerMove={moveStroke}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            onPointerLeave={endStroke}
          />
        </div>
        <p className="text-muted text-sm">{t('contracts.signaturePad.hint')}</p>
        <ModalActions>
          <Button type="button" variant="secondary" onClick={clearCanvas}>
            {t('contracts.signaturePad.clear')}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={() => void onConfirm()}>
            {t('contracts.signaturePad.save')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
