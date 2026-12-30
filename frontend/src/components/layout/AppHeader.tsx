import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { BookOpen, ChevronDown, Compass, CircleHelp, CodeXml, FileText, GraduationCap, Info, LifeBuoy, Menu, LogOut, Palette, Settings, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react'
import backpack from '@/assets/backpack.png'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { AboutDialog } from '@/components/help/AboutDialog'
import { OnboardingDialog } from '@/components/help/OnboardingDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { REPO_URL } from '@/lib/project'
import { useLogout, type SessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'
import { useOnboardingStore } from '@/store/onboarding'
import { t } from '@/lib/i18n'

const NAV_LINK =
  'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground'

/** What "Configurar" opens. */
const SETTINGS = [
  { to: '/personagem', label: t('Personagem', 'Character'), icon: Palette },
  { to: '/configuracoes', label: t('Geral', 'General'), icon: SlidersHorizontal },
] as const

/** The help dialog the "Ajuda" items open, from the desktop menu or the phone's. */
type HelpActions = { onAbout: () => void }

/**
 * The signed-in pages' header: the backpack, the menus and the adventurer's menu.
 * On phones the menus fold into one "☰" menu, grouped like the desktop's.
 */
export function AppHeader({ user }: { user: SessionUser }) {
  const [about, setAbout] = useState(false)
  const help: HelpActions = { onAbout: () => setAbout(true) }

  return (
    <header className="flex items-center gap-2 border-b bg-card px-3 py-2 md:gap-3 md:px-4">
      <Link to="/" aria-label={t('Bagtale: início', 'Bagtale: home')} className="shrink-0">
        <img src={backpack} alt="" className="size-8 [image-rendering:pixelated]" />
      </Link>
      <Separator orientation="vertical" className="mx-1 h-5 data-vertical:self-center md:mx-2" />
      <MobileMenu {...help} />
      <nav className="flex gap-1 max-sm:hidden" aria-label={t('Principal', 'Main')}>
        <Link to="/" activeOptions={{ exact: true }} className={NAV_LINK}>
          <BookOpen className="size-4" />
          <span>{t('Histórias', 'Stories')}</span>
        </Link>
        <Link to="/comunidade" className={NAV_LINK} data-tour="community">
          <Compass className="size-4" />
          <span>{t('Comunidade', 'Community')}</span>
        </Link>
        <SettingsMenu />
        <HelpMenu {...help} />
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <UserMenu user={user} />
      </div>
      <OnboardingDialog />
      <AboutDialog open={about} onOpenChange={setAbout} />
    </header>
  )
}

function SettingsMenu() {
  const matchRoute = useMatchRoute()
  const active = SETTINGS.some(({ to }) => matchRoute({ to, fuzzy: true }))

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={NAV_LINK} data-status={active ? 'active' : undefined}>
        <Settings className="size-4" />
        <span>{t('Configurar', 'Settings')}</span>
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <SettingsItems />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** "Ajuda"'s items, in the desktop menu and the phone's. */
function HelpItems({ onAbout }: HelpActions) {
  const showOnboarding = useOnboardingStore((state) => state.show)
  return (
    <>
      <DropdownMenuItem onSelect={showOnboarding}>
        <GraduationCap /> {t('Como usar', 'How to use')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <a href={`${REPO_URL}/issues`} target="_blank" rel="noopener">
          <LifeBuoy /> {t('Relatar um problema', 'Report a problem')}
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={REPO_URL} target="_blank" rel="noopener">
          <CodeXml /> {t('Código no GitHub', 'Code on GitHub')}
        </a>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link to="/termos">
          <FileText /> {t('Termos de Uso', 'Terms of Use')}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link to="/privacidade">
          <ShieldCheck /> {t('Política de Privacidade', 'Privacy Policy')}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onAbout}>
        <Info /> {t('Sobre o Projeto', 'About the project')}
      </DropdownMenuItem>
    </>
  )
}

/** "Configurar"'s pages, in the desktop menu and the phone's. */
function SettingsItems() {
  return SETTINGS.map(({ to, label, icon: Icon }) => (
    <DropdownMenuItem key={label} asChild>
      <Link to={to}>
        <Icon />
        {label}
      </Link>
    </DropdownMenuItem>
  ))
}

function HelpMenu(help: HelpActions) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={NAV_LINK}>
        <CircleHelp className="size-4" />
        <span>{t('Ajuda', 'Help')}</span>
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-max">
        <HelpItems {...help} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Phones only: every page and help item behind "☰", in the desktop menus' groups. */
function MobileMenu(help: HelpActions) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(NAV_LINK, 'px-2 sm:hidden')} aria-label={t('Abrir o menu', 'Open the menu')}>
        <Menu className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[calc(100dvh-5rem)] w-64 overflow-y-auto">
        <DropdownMenuItem asChild>
          <Link to="/" activeOptions={{ exact: true }}>
            <BookOpen /> {t('Histórias', 'Stories')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/comunidade">
            <Compass /> {t('Comunidade', 'Community')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('Configurar', 'Settings')}</DropdownMenuLabel>
        <SettingsItems />
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('Ajuda', 'Help')}</DropdownMenuLabel>
        <HelpItems {...help} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function UserMenu({ user }: { user: SessionUser }) {
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(NAV_LINK, 'px-1.5')} aria-label={t(`Conta de ${user.name}`, `${user.name}'s account`)}>
        {/* A bust: the drawing is taller than the box, so only the hat to the chest shows. */}
        <span className="flex size-7 shrink-0 items-start justify-center overflow-hidden rounded-md bg-muted">
          <PixelCharacter look={user.look} scale={1.5} className="shrink-0" />
        </span>
        <span className="max-w-32 truncate max-sm:sr-only">{user.name}</span>
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max min-w-48">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{user.name}</span>
          <span className="text-xs font-normal">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/p/$slug" params={{ slug: user.profileSlug }}>
            <UserRound /> {t('Minha página', 'My page')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logout.mutate(undefined, { onSettled: () => void navigate({ to: '/login' }) })}>
          <LogOut /> {t('Sair', 'Sign out')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
