'use client';

import { useRouter } from 'next/navigation';
import { Link2, LogOut, Pause, Play, ScrollText, Settings, User as UserIcon } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useMotionStore, useReducedMotion, useSystemReducedMotion } from '@/stores/motion-store';
import { FloatingMenu, MenuItem } from '@/components/ui/floating-menu';

export function UserMenu() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const reducedMotion = useReducedMotion();
  const systemReduced = useSystemReducedMotion();
  const setMotion = useMotionStore((s) => s.setMode);

  const initial = user?.name ? user.name.charAt(0).toUpperCase() : null;

  return (
    <FloatingMenu
      align="end"
      panelClassName="w-64"
      renderTrigger={(p) => (
        <button
          type="button"
          {...p}
          aria-label="Menu do usuário"
          className="tap-target ml-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground transition-theme hover:brightness-110 active:scale-[0.97] aria-expanded:ring-4 aria-expanded:ring-primary/20"
        >
          {initial ?? <UserIcon className="h-4 w-4" />}
        </button>
      )}
    >
      {(close) => (
        <div className="flex flex-col">
          {user && (
            <div className="mb-1 flex items-center gap-3 rounded-xl bg-muted/60 px-2.5 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {initial ?? <UserIcon className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
          )}
          <MenuItem icon={Settings} title="Configurações" href="/settings" onSelect={close} />
          <MenuItem icon={Link2} title="Open Finance" href="/open-finance" onSelect={close} />
          <MenuItem icon={ScrollText} title="Resumo do mês" href="/summary" onSelect={close} />
          <div className="my-1 h-px bg-border/60" />
          {/* liga/desliga o movimento do 3D (o padrão segue o sistema) */}
          <MenuItem
            icon={reducedMotion ? Play : Pause}
            title={reducedMotion ? 'Ligar animações 3D' : 'Pausar animações 3D'}
            description={
              reducedMotion
                ? systemReduced
                  ? 'Paradas porque o sistema pede menos movimento'
                  : 'Paradas por você'
                : 'Moedas, objetos e transições em movimento'
            }
            onSelect={() => setMotion(reducedMotion ? 'full' : 'reduced')}
          />
          <div className="my-1 h-px bg-border/60" />
          <MenuItem
            icon={LogOut}
            title="Sair"
            tone="danger"
            onSelect={() => {
              close();
              logout();
              router.replace('/login');
            }}
          />
        </div>
      )}
    </FloatingMenu>
  );
}
