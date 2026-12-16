import { brand } from './brand'
import { cn } from '@/lib/utils'

// A complete horizontal lockup, shared by the app shell, the legal pages and the brand editor.
export function BrandIdentity({ logo = brand.logo, compact = false, tagline }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <img src={logo} alt={brand.name} width={1442} height={451} className={cn('object-contain object-left', compact ? 'h-7 w-[90px]' : 'h-9 w-[115px]')} />
      {tagline && <span className="text-[11px] font-semibold text-highlight">{tagline}</span>}
    </div>
  )
}
