import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Container, Square, RefreshCw, Trash2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { listContainers, stopContainer, removeContainer, getContainerLogs } from '@/lib/api';
import { timeAgo } from '@/lib/utils';

export function ContainersPage() {
  const qc = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const [logs, setLogs] = useState<{ id: string; content: string } | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);

  const { data: containers = [], isLoading, refetch } = useQuery({
    queryKey: ['containers', showAll],
    queryFn: () => listContainers(showAll),
  });

  const stopMutation = useMutation({
    mutationFn: stopContainer,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['containers'] }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeContainer(id, false),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['containers'] }),
  });

  const handleShowLogs = async (id: string) => {
    setLogsLoading(true);
    try {
      const content = await getContainerLogs(id, 200);
      setLogs({ id, content });
    } catch { /* skip */ } finally {
      setLogsLoading(false);
    }
  };

  const stateColors: Record<string, 'success' | 'warning' | 'error' | 'secondary'> = {
    running: 'success',
    exited: 'secondary',
    paused: 'warning',
    dead: 'error',
  };

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-semibold">Containers</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {containers.filter((c) => c.state === 'running').length} running ·{' '}
            {containers.length} total
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={showAll ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowAll(!showAll)}
            className="text-xs"
          >
            {showAll ? 'All containers' : 'Running only'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
        {/* Container list */}
        <div className="space-y-2 overflow-y-auto">
          {isLoading ? (
            <div className="text-center text-muted-foreground text-sm py-8">Loading...</div>
          ) : containers.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground border-2 border-dashed border-border rounded-xl">
              <Container className="h-8 w-8" />
              <p className="text-sm">No containers found</p>
            </div>
          ) : (
            containers.map((c) => (
              <Card
                key={c.id}
                className="hover:border-border/80 transition-colors cursor-pointer"
                onClick={() => handleShowLogs(c.id)}
              >
                <CardContent className="py-3 px-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-medium">
                          {c.names[0]?.replace('/', '') ?? c.id.slice(0, 12)}
                        </span>
                        <Badge variant={stateColors[c.state] ?? 'secondary'} className="text-xs">
                          {c.state}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{c.image}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{timeAgo(c.created)}</p>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={() => handleShowLogs(c.id)}
                        title="View logs"
                      >
                        <FileText className="h-3.5 w-3.5" />
                      </Button>
                      {c.state === 'running' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-yellow-400"
                          onClick={() => stopMutation.mutate(c.id)}
                          title="Stop"
                        >
                          <Square className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-400"
                        onClick={() => {
                          if (confirm(`Remove container ${c.names[0]}?`)) {
                            removeMutation.mutate(c.id);
                          }
                        }}
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Logs panel */}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">
            {logs ? `Logs: ${logs.id.slice(0, 12)}` : 'Container Logs'}
          </h3>
          <div className="flex-1 rounded-md border border-border bg-[#030712] overflow-hidden">
            {logsLoading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                Loading logs...
              </div>
            ) : logs ? (
              <ScrollArea className="h-full">
                <pre className="p-4 text-xs font-mono text-gray-300 whitespace-pre-wrap leading-relaxed">
                  {logs.content}
                </pre>
              </ScrollArea>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                Click a container to view logs
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
