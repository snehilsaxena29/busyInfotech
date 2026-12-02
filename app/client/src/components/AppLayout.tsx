import { NavLink, Outlet } from 'react-router-dom';
import {
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  Repeat,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAlerts } from '@/context/AlertsContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ThemeVoiceToggle } from '@/components/ThemeVoiceToggle';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/subscriptions', label: 'Subscriptions', icon: Repeat },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/alerts', label: 'Overdue Alerts', icon: Bell },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { alertCount } = useAlerts();

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-sidebar text-sidebar-foreground border-b md:border-b-0 md:border-r border-sidebar-border flex flex-col justify-between">
        <div>
          <div className="px-6 py-5 border-b border-sidebar-border">
            <h1 className="text-lg font-semibold tracking-tight">
              Billing Portal
            </h1>
            <p className="text-xs text-muted-foreground">
              Subscription &amp; Invoice Ops
            </p>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{item.label}</span>
                  {item.to === '/alerts' && alertCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="px-1.5 py-0 text-xs min-w-5 justify-center"
                    >
                      {alertCount}
                    </Badge>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t space-y-3">
          <ThemeVoiceToggle />
          {user && (
            <div className="space-y-1">
              <div className="text-sm font-medium truncate">{user.name}</div>
              <div className="text-xs text-muted-foreground truncate">
                {user.email}
              </div>
              <Badge
                variant={user.role === 'BILLING_ADMIN' ? 'default' : 'secondary'}
                className="mt-1"
              >
                {user.role === 'BILLING_ADMIN'
                  ? 'Billing Admin'
                  : 'Account Manager'}
              </Badge>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={logout}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
