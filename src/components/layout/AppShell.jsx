import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { DropdownMenu } from 'radix-ui'
import { ArrowLeftIcon, BellIcon, CompassIcon, HouseIcon, LandmarkIcon, LogOutIcon, UserRoundIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, exitDemo, isDemo } from '@/data/api'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/dialogs'
import { Notice } from '@/components/shared/ui'
import { useSession } from '@/domains/session/SessionProvider'
import { firstName, initials } from '@/lib/format'
import { useRouteFocus } from '@/lib/hooks'
import { brand } from '@/brand/brand'
import { BrandIdentity } from '@/brand/BrandIdentity'
import { logoOf, useLiveBrand } from '@/brand/live'
import { LegalLinks } from '@/domains/legal/LegalPages'

const NAV = [
  { to: '/', label: 'Beranda', icon: HouseIcon, match: (p) => p === '/' || p.startsWith('/monitoring') },
  { to: '/my-kpr', label: 'KPR Saya', icon: LandmarkIcon, match: (p) => p.startsWith('/my-kpr') || p.startsWith('/apply') || p.startsWith('/optimize') },
  { to: '/explore', label: 'Jelajahi', icon: CompassIcon, match: (p) => p.startsWith('/explore') || p.startsWith('/education') },
  { to: '/activity', label: 'Aktivitas', icon: BellIcon, match: (p) => p.startsWith('/activity') },
  { to: '/profile', label: 'Profil', icon: UserRoundIcon, match: (p) => p.startsWith('/profile') },
]

export function Brand({ compact = false, tagline }) {
  const logo = logoOf(useLiveBrand())
  return <BrandIdentity logo={logo} compact={compact} tagline={tagline} />
}

const unreadLabel = (n) => (n > 9 ? '9+' : String(n))

// Five items, never disabled (PRD §4.1). Desktop sidebar ≥1024px, bottom nav below.
export function AppShell() {
  const { pathname } = useLocation()
  const [unread, setUnread] = useState(0)
  useRouteFocus(pathname)

  useEffect(() => {
    let alive = true
    api.dashboard
      .getSnapshot()
      .then((s) => alive && setUnread(s.unreadActivities))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [pathname])

  return (
    <div className="flex min-h-dvh bg-background">
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Lewati ke konten
      </a>
      <aside className="sticky top-0 hidden h-dvh w-[236px] shrink-0 flex-col gap-8 border-r border-border bg-card px-[18px] py-5 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav data-tour="nav" aria-label="Navigasi utama" className="flex flex-col gap-1.5">
          {NAV.map((n) => {
            const active = n.match(pathname)
            return (
              <NavLink
                key={n.to}
                to={n.to}
                aria-current={active ? 'page' : undefined}
                className={cn('flex min-h-12 items-center gap-3 rounded-md px-3.5 text-[15px] transition-colors', active ? 'bg-secondary font-bold text-primary' : 'font-medium text-muted-foreground hover:bg-muted')}
              >
                <n.icon className="size-5" aria-hidden />
                <span className="flex-1">{n.label}</span>
                {n.to === '/activity' && unread > 0 && (
                  <span className="rounded-full bg-cta px-2 py-0.5 text-[11px] font-bold text-cta-foreground">
                    {unreadLabel(unread)}
                    <span className="sr-only"> belum dibaca</span>
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6 lg:h-[76px] lg:px-12">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <span className="hidden text-[15px] font-semibold text-muted-foreground lg:block">{brand.tagline}</span>
          <div className="flex items-center gap-2">
            <NavLink to="/activity" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`} className="relative flex size-11 items-center justify-center rounded-md hover:bg-muted">
              <BellIcon className="size-5" aria-hidden />
              {unread > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-cta ring-2 ring-card" />}
            </NavLink>
            <ProfileMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 px-4 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] outline-none sm:px-6 lg:px-12 lg:pt-9 lg:pb-12">
          <div className="mx-auto flex max-w-[1108px] flex-col gap-6">
            {isDemo && (
              <Notice
                role="status"
                title="Mode demo"
                action={
                  <Button variant="neutral" size="sm" onClick={exitDemo}>
                    Keluar demo
                  </Button>
                }
              >
                Data contoh, hanya tersimpan di browser ini dan tidak dikirim ke bank.
              </Notice>
            )}
            <Outlet />
            <LegalLinks />
          </div>
        </main>
      </div>

      <nav data-tour="nav" aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-1 border-t border-border bg-card px-2 py-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] lg:hidden">
        {NAV.map((n) => {
          const active = n.match(pathname)
          return (
            <NavLink key={n.to} to={n.to} aria-current={active ? 'page' : undefined} className={cn('relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-md text-[11px]', active ? 'bg-secondary font-bold text-primary' : 'font-medium text-muted-foreground')}>
              <n.icon className="size-[22px]" aria-hidden />
              {n.label}
              {n.to === '/activity' && unread > 0 && <span className="absolute top-1.5 left-1/2 ml-1.5 size-2.5 rounded-full bg-cta ring-2 ring-card" aria-hidden />}
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}

// Sign-out confirmation, shared by the Profile page and the profile menu.
export function LogoutDialog({ open, onOpenChange }) {
  const navigate = useNavigate()
  const { logout } = useSession()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      destructive={false}
      title={`Keluar dari ${brand.name}?`}
      body="Draft dan data KPR yang sudah tersimpan tidak dihapus. Kamu bisa masuk lagi dengan email dan password yang sama."
      confirmLabel="Keluar"
      onConfirm={async () => {
        await logout()
        navigate('/login', { replace: true })
      }}
    />
  )
}

const menuItem = 'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-semibold outline-none select-none data-[highlighted]:bg-muted'

function ProfileMenu() {
  const navigate = useNavigate()
  const { session } = useSession()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const name = session?.user?.name
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label={`Menu profil ${firstName(name)}`.trim()} className="flex size-11 items-center justify-center rounded-full">
          <span className="flex size-[38px] items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary" aria-hidden>
            {initials(name)}
          </span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={8} className="z-50 flex min-w-48 flex-col gap-0.5 rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
            <DropdownMenu.Item className={menuItem} onSelect={() => navigate('/profile')}>
              <UserRoundIcon className="size-4" aria-hidden />
              Lihat Profil
            </DropdownMenu.Item>
            <DropdownMenu.Item className={cn(menuItem, 'text-danger')} onSelect={() => setLogoutOpen(true)}>
              <LogOutIcon className="size-4" aria-hidden />
              Keluar
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  )
}

// Page title row: optional back, crumb, title/subtitle and the page's own actions.
export function PageHeader({ title, subtitle, back, crumb, actions }) {
  const navigate = useNavigate()
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-[1_1_240px] items-start gap-3.5">
        {back && (
          <button type="button" onClick={() => (typeof back === 'function' ? back() : navigate(back))} aria-label="Kembali" className="flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-card hover:border-primary">
            <ArrowLeftIcon className="size-5" aria-hidden />
          </button>
        )}
        <div className="flex min-w-0 flex-col gap-1.5">
          {crumb && <span className="text-[13px] font-medium text-muted-foreground">{crumb}</span>}
          <h1 className="text-[34px] leading-[1.1] font-display text-pretty lg:text-[46px]">{title}</h1>
          {subtitle && <p className="text-base text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  )
}
