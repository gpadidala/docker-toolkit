import React, { useState } from 'react';
import { Upload, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useDockerStore } from '@/store/docker.store';

export function PushPage() {
  const { lastBuiltTag, hitlState } = useDockerStore();
  const [registry, setRegistry] = useState('docker.io');
  const [repo, setRepo] = useState('');
  const [username, setUsername] = useState('');
  const [tag, setTag] = useState(lastBuiltTag ?? '');

  const canPush = hitlState === 'BUILD_COMPLETE' || hitlState === 'PUSH_READY';

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Upload className="h-5 w-5" />
          Push to Registry
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Push your built image to any container registry
        </p>
      </div>

      {!canPush && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 text-sm text-yellow-400">
          Build an image first before pushing. Complete the Generate → Build → Push workflow.
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Registry Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'dockerhub', label: 'Docker Hub', url: 'docker.io' },
              { id: 'ghcr', label: 'GitHub GHCR', url: 'ghcr.io' },
              { id: 'ecr', label: 'AWS ECR', url: '*.dkr.ecr.*.amazonaws.com' },
              { id: 'acr', label: 'Azure ACR', url: '*.azurecr.io' },
              { id: 'gar', label: 'Google Artifact Registry', url: '*.pkg.dev' },
              { id: 'custom', label: 'Custom OCI', url: 'custom' },
            ].map((r) => (
              <button
                key={r.id}
                onClick={() => setRegistry(r.url)}
                className={`p-3 rounded-lg border text-left text-sm transition-colors ${
                  registry === r.url
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border text-muted-foreground hover:border-border/80'
                }`}
              >
                <p className="font-medium">{r.label}</p>
                <p className="text-xs mt-0.5 font-mono opacity-60">{r.url}</p>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Image Tag (local)</label>
              <Input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="my-app:latest"
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Username / Org</label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="myusername"
                className="text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Repository</label>
              <Input
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                placeholder="my-app"
                className="text-sm"
              />
            </div>
          </div>

          {tag && username && repo && (
            <div className="text-xs text-muted-foreground bg-muted/50 rounded-md p-3">
              <span className="text-foreground">Push target: </span>
              <code className="text-primary font-mono">
                {registry !== 'docker.io' ? `${registry}/` : ''}{username}/{repo}:{tag.split(':')[1] ?? 'latest'}
              </code>
            </div>
          )}

          <Button
            className="w-full gap-2"
            disabled={!canPush || !tag || !username || !repo}
          >
            <Upload className="h-4 w-4" />
            Push Image
          </Button>

          <p className="text-xs text-muted-foreground text-center">
            Registry push with full auth support coming in next release.
            Configure credentials via environment variables.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
