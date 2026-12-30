import { Badge } from '@/components/ui/badge'
import { VISIBILITY_LABELS, type Visibility } from '@/lib/stories'
import { cn } from '@/lib/utils'

/** Draft gray, friends-only yellow, public green. */
const STYLES: Record<Visibility, string> = {
  private: 'border-stone-300 bg-stone-200 text-stone-700',
  friends: 'border-amber-300 bg-amber-100 text-amber-800',
  public: 'border-emerald-300 bg-emerald-100 text-emerald-800',
}

/** A story's status (Rascunho, Só quem tem conta, Pública), in the list and the editor. */
export function StatusBadge({ visibility, className }: { visibility: Visibility; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STYLES[visibility], className)}>
      {VISIBILITY_LABELS[visibility]}
    </Badge>
  )
}
