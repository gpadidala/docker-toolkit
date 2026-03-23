import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Cpu, HardDrive } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getActiveProvider } from '@/lib/api';

export function TopBar() {
  const { data: provider } = useQuery({
    queryKey: ['active-provider'],
    queryFn: getActiveProvider,
    staleTime: 30_000,
  });

  return (
    <header className="h-12 border-b border-border bg-card flex items-center px-4 gap-4 shrink-0">
      <div className="flex items-center gap-1.5">
        <Activity className="h-3.5 w-3.5 text-green-400" />
        <span className="text-xs text-muted-foreground">Docker connected</span>
      </div>

      <div className="flex items-center gap-1.5">
        <Cpu className="h-3.5 w-3.5 text-blue-400" />
        <span className="text-xs text-muted-foreground">
          {provider ? (
            <>
              <Badge
                variant={provider.tier === 'local' ? 'success' : 'info'}
                className="text-xs mr-1"
              >
                {provider.tier === 'local' ? 'Local' : 'Cloud'}
              </Badge>
              {provider.displayName}
            </>
          ) : (
            'Loading AI provider...'
          )}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-4">
        <span className="text-xs text-muted-foreground">
          Press <kbd className="px-1.5 py-0.5 rounded bg-muted text-xs font-mono">⌘K</kbd> for commands
        </span>
      </div>
    </header>
  );
}
