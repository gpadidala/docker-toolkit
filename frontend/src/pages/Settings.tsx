import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Settings2, Cpu, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { listProviders, getActiveProvider, switchProvider, testProvider } from '@/lib/api';

export function SettingsPage() {
  const { data: providers = [] } = useQuery({ queryKey: ['providers'], queryFn: listProviders });
  const { data: activeProvider } = useQuery({ queryKey: ['active-provider'], queryFn: getActiveProvider });

  const switchMutation = useMutation({
    mutationFn: switchProvider,
  });

  const testMutation = useMutation({
    mutationFn: testProvider,
  });

  const tierColors = {
    local: 'success',
    cloud: 'info',
    custom: 'secondary',
  } as const;

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Settings2 className="h-5 w-5" />
          Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Configure AI provider, registries, and preferences
        </p>
      </div>

      {/* AI Provider */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cpu className="h-4 w-4" />
            AI Engine
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Active provider:</span>
            <span className="font-medium">{activeProvider?.displayName ?? '—'}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {providers.map((p: { id: string; displayName: string; tier: string; enabled: boolean }) => (
              <div
                key={p.id}
                className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                  activeProvider?.id === p.id
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-border/80'
                }`}
              >
                <div>
                  <p className="text-sm font-medium">{p.displayName}</p>
                  <Badge
                    variant={tierColors[p.tier as keyof typeof tierColors] ?? 'secondary'}
                    className="text-xs mt-1"
                  >
                    {p.tier}
                  </Badge>
                </div>
                {activeProvider?.id !== p.id && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => switchMutation.mutate(p.id)}
                    disabled={switchMutation.isPending}
                  >
                    Use
                  </Button>
                )}
                {activeProvider?.id === p.id && (
                  <Badge variant="success" className="text-xs">Active</Badge>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => testMutation.mutate()}
              disabled={testMutation.isPending}
              className="gap-2"
            >
              {testMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cpu className="h-3.5 w-3.5" />
              )}
              Test Connection
            </Button>
            {testMutation.data && (
              <span className="text-xs flex items-center gap-1">
                {testMutation.data.connected ? (
                  <><CheckCircle className="h-3.5 w-3.5 text-green-400" />
                  Connected ({testMutation.data.latencyMs}ms)</>
                ) : (
                  <><XCircle className="h-3.5 w-3.5 text-red-400" />
                  {testMutation.data.error}</>
                )}
              </span>
            )}
          </div>

          <div className="text-xs text-muted-foreground bg-muted/50 rounded-md p-3 space-y-1">
            <p className="font-medium text-foreground">Configure additional providers via .env:</p>
            <p><code className="text-primary">OPENAI_API_KEY</code>, <code className="text-primary">ANTHROPIC_API_KEY</code>, <code className="text-primary">GEMINI_API_KEY</code></p>
            <p><code className="text-primary">GROQ_API_KEY</code>, <code className="text-primary">MISTRAL_API_KEY</code></p>
            <p><code className="text-primary">CUSTOM_LLM_BASE_URL</code> + <code className="text-primary">CUSTOM_LLM_MODEL</code> for BYO endpoint</p>
            <p>Restart the backend after setting new keys.</p>
          </div>
        </CardContent>
      </Card>

      {/* HITL Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Human Review Gate</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          <p>
            Human-in-the-Loop review is <strong className="text-foreground">enabled by default</strong>.
            All Dockerfiles must be manually approved before building.
          </p>
          <p>
            To enable CI/CD bypass mode, set <code className="text-primary">HITL_BYPASS=true</code> in your environment.
          </p>
          <p className="text-yellow-400">
            ⚠ Bypass mode is logged in the audit trail. Use only in trusted automated pipelines.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
