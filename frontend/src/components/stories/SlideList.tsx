import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Ellipsis, MapPin, Pencil, Trash2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRef, useState } from 'react'
import type { Slide } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const INSTRUCTIONS = {
  draggable: t(
    'Enter abre o slide. Para mover, pressione espaço, use as setas para cima e para baixo e pressione espaço de novo para soltar. Esc cancela.',
    'Enter opens the slide. To move it, press space, use the up and down arrows and press space again to drop it. Esc cancels.',
  ),
}

function announcements(position: (id: string | number) => number): Announcements {
  return {
    onDragStart: ({ active }) => t(`Slide ${position(active.id)} pego.`, `Slide ${position(active.id)} picked up.`),
    onDragOver: ({ over }) => (over ? t(`Na posição ${position(over.id)}.`, `At position ${position(over.id)}.`) : undefined),
    onDragEnd: ({ over }) =>
      over ? t(`Slide solto na posição ${position(over.id)}.`, `Slide dropped at position ${position(over.id)}.`) : t('Slide solto.', 'Slide dropped.'),
    onDragCancel: () => t('Movimento cancelado.', 'Move canceled.'),
  }
}

/**
 * The story's slides, top to bottom in the order they play. Each card drags to a new position
 * (mouse, a long touch, or the keyboard: space, arrows, space); a click or Enter opens it.
 */
export function SlideList({ slides, selectedId, locked, onOpen, onRemove, onReorder }: {
  slides: Slide[]
  selectedId?: string
  locked: boolean
  onOpen: (slide: Slide) => void
  /** Asks to remove the slide (the caller confirms). */
  onRemove: (slide: Slide) => void
  /** Saves the new order; the list shows it right away and falls back if saving fails. */
  onReorder: (ids: string[]) => Promise<unknown>
}) {
  const [pending, setPending] = useState<string[] | null>(null)
  // Letting go after a drag also clicks the card; that click shouldn't open it.
  const dragging = useRef(false)
  const endDrag = () => setTimeout(() => { dragging.current = false }, 0)
  const open = (slide: Slide) => { if (!dragging.current) onOpen(slide) }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter opens the slide, so only Space picks it up and drops it.
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )
  const byId = new Map(slides.map((slide) => [slide.id, slide]))
  const ordered = pending ? pending.flatMap((id) => byId.get(id) ?? []) : slides

  async function onDragEnd({ active, over }: DragEndEvent) {
    endDrag()
    if (!over || active.id === over.id) return
    const ids = ordered.map((slide) => slide.id)
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    setPending(next)
    try {
      await onReorder(next)
    } finally {
      setPending(null)
    }
  }

  return (
    <DndContext
      accessibility={{ screenReaderInstructions: INSTRUCTIONS, announcements: announcements((id) => ordered.findIndex((slide) => slide.id === id) + 1) }}
      sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis, restrictToParentElement]} onDragStart={() => { dragging.current = true }} onDragCancel={endDrag} onDragEnd={(event) => void onDragEnd(event)}>
      <SortableContext items={ordered.map((slide) => slide.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-2">
          {ordered.map((slide, index) => (
            <SlideItem key={slide.id} slide={slide} index={index} selected={slide.id === selectedId} locked={locked || pending !== null} onOpen={open} onRemove={onRemove} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

function SlideItem({ slide, index, selected, locked, onOpen, onRemove }: {
  slide: Slide
  index: number
  selected: boolean
  locked: boolean
  onOpen: (slide: Slide) => void
  onRemove: (slide: Slide) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id, disabled: locked })

  // The whole card drags: a click (no movement) or Enter opens it; Space picks it up from the keyboard.
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`Slide ${index + 1}: ${slide.title}`}
      onClick={() => onOpen(slide)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) onOpen(slide)
        else listeners?.onKeyDown?.(event)
      }}
      className={cn(
        'relative flex touch-manipulation items-start gap-3 rounded-lg border bg-card py-3 pr-1.5 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
        locked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
        selected ? 'border-primary bg-primary/10' : 'hover:bg-muted',
        isDragging && 'z-10 shadow-lg ring-2 ring-primary/40',
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary font-pixel text-[9px] text-white">{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{slide.title}</span>
        <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
          <MapPin className="size-3 shrink-0" />
          {slide.place || t('Lugar não informado', 'No place given')}
        </span>
      </span>
      {!locked && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${t('Opções de', 'Options for')} ${slide.title}`}
            // Its clicks and keys are its own, not the card's (open, drag).
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            className="-mt-1.5 shrink-0 cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"
          >
            <Ellipsis className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
            <DropdownMenuItem onSelect={() => onOpen(slide)}>
              <Pencil /> {t('Editar', 'Edit')}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => onRemove(slide)}>
              <Trash2 /> {t('Remover', 'Remove')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}
