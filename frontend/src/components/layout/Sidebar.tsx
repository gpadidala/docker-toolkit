import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Wand2,
  Hammer,
  Upload,
  Layers,
  Container,
  BookOpen,
  Settings,
  Terminal,
  FileCode2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  { to: '/generate', icon: Wand2, label: 'Generate' },
  { to: '/build', icon: Hammer, label: 'Build & Validate' },
  { to: '/push', icon: Upload, label: 'Push' },
  { to: '/compose', icon: FileCode2, label: 'Compose' },
  { to: '/images', icon: Layers, label: 'Images' },
  { to: '/containers', icon: Container, label: 'Containers' },
  { to: '/commands', icon: Terminal, label: 'Commands' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  return (
    <aside className="w-56 shrink-0 border-r border-border bg-card flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-4 border-b border-border">
        <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center">
          <span className="text-white text-xs font-bold">DT</span>
        </div>
        <div>
          <p className="text-sm font-semibold leading-none">Docker Toolkit</p>
          <p className="text-xs text-muted-foreground mt-0.5">AI Container Workbench</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map(({ to, icon: Icon, label, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-border">
        <p className="text-xs text-muted-foreground text-center">
          v1.0.0 · AI-Powered
        </p>
      </div>
    </aside>
  );
}
