import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Layers, Container, Wand2, Hammer, HardDrive, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { listImages, listContainers, getSystemInfo } from '@/lib/api';
import { formatBytes, timeAgo } from '@/lib/utils';

function StatCard({
  title,
  value,
  icon: Icon,
  color = 'text-primary',
  subtitle,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color?: string;
  subtitle?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          <div className={`p-2.5 rounded-lg bg-muted ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();

  const { data: images = [] } = useQuery({ queryKey: ['images'], queryFn: listImages });
  const { data: containers = [] } = useQuery({ queryKey: ['containers'], queryFn: () => listContainers(true) });
  const { data: sysInfo } = useQuery({ queryKey: ['system-info'], queryFn: getSystemInfo });

  const runningContainers = containers.filter((c) => c.state === 'running');
  const totalSize = images.reduce((sum, img) => sum + img.size, 0);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          AI-powered Docker workbench overview
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Local Images"
          value={images.length}
          icon={Layers}
          color="text-blue-400"
          subtitle={formatBytes(totalSize)}
        />
        <StatCard
          title="Running Containers"
          value={runningContainers.length}
          icon={Container}
          color="text-green-400"
          subtitle={`${containers.length} total`}
        />
        <StatCard
          title="Docker Version"
          value={sysInfo?.version?.Version ?? '—'}
          icon={Activity}
          color="text-cyan-400"
        />
        <StatCard
          title="Disk Usage"
          value={formatBytes(totalSize)}
          icon={HardDrive}
          color="text-purple-400"
          subtitle="image storage"
        />
      </div>

      {/* Quick actions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={() => navigate('/generate')} className="gap-2" size="sm">
            <Wand2 className="h-4 w-4" />
            Generate Dockerfile
          </Button>
          <Button onClick={() => navigate('/build')} variant="outline" className="gap-2" size="sm">
            <Hammer className="h-4 w-4" />
            Build Image
          </Button>
          <Button onClick={() => navigate('/compose')} variant="outline" className="gap-2" size="sm">
            Generate Compose
          </Button>
          <Button onClick={() => navigate('/images')} variant="ghost" className="gap-2" size="sm">
            <Layers className="h-4 w-4" />
            View Images
          </Button>
        </CardContent>
      </Card>

      {/* Recent images */}
      {images.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center justify-between">
              Recent Images
              <Button variant="ghost" size="sm" onClick={() => navigate('/images')} className="text-xs">
                View all →
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {images.slice(0, 5).map((img) => (
                <div key={img.id} className="flex items-center justify-between text-sm py-1.5 border-b border-border last:border-0">
                  <div className="flex flex-wrap gap-1">
                    {img.repoTags.length > 0 ? (
                      img.repoTags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="font-mono text-xs">{tag}</Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">{img.id.slice(7, 19)}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{formatBytes(img.size)}</span>
                    <span>{timeAgo(img.created)}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Running containers */}
      {runningContainers.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center justify-between">
              Running Containers
              <Button variant="ghost" size="sm" onClick={() => navigate('/containers')} className="text-xs">
                View all →
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {runningContainers.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center justify-between text-sm py-1.5 border-b border-border last:border-0">
                  <div>
                    <span className="font-mono text-xs text-foreground">{c.names[0]?.replace('/', '')}</span>
                    <span className="text-xs text-muted-foreground ml-2">{c.image}</span>
                  </div>
                  <Badge variant="success" className="text-xs">running</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
