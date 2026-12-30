import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** An RPG dialog box: the speaker's name on a tab, the text in the pixel body face. */
export function DialogBox({ speaker, children, className }: { speaker?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative border-4 border-piper-ivory bg-piper-petroleum p-4 text-piper-ivory shadow-[4px_4px_0_0_#1c1917]', className)}>
      {speaker && (
        <span className="absolute -top-4 left-3 border-4 border-piper-ivory bg-piper-gold px-2 py-0.5 font-pixel text-[10px] leading-none text-piper-petroleum">
          {speaker}
        </span>
      )}
      <div className="font-pixel-body text-xl leading-6">{children}</div>
    </div>
  )
}
