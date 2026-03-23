import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Layers, Trash2, Tag, RefreshCw, HardDrive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { listImages, removeImage, pruneImages } from '@/lib/api';
import { formatBytes, timeAgo } from '@/lib/utils';

export function ImagesPage() {
  const qc = useQueryClient();
  const { data: images = [], isLoading, refetch } = useQuery({
    queryKey: ['images'],
    queryFn: listImages,
  });

  const removeMutation = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) =>
      removeImage(id, force),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['images'] }),
  });

  const pruneMutation = useMutation({
    mutationFn: pruneImages,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['images'] }),
  });

  const totalSize = images.reduce((sum, img) => sum + img.size, 0);

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-semibold">Images</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {images.length} images · {formatBytes(totalSize)} total
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => pruneMutation.mutate()}
            disabled={pruneMutation.isPending}
            className="gap-2 text-yellow-400 border-yellow-400/30 hover:bg-yellow-400/10"
          >
            <HardDrive className="h-3.5 w-3.5" />
            Prune
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center flex-1 text-muted-foreground">
          Loading images...
        </div>
      ) : images.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 gap-3 text-muted-foreground border-2 border-dashed border-border rounded-xl">
          <Layers className="h-8 w-8" />
          <p className="text-sm">No images found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {images.map((img) => (
            <Card key={img.id} className="hover:border-border/80 transition-colors">
              <CardContent className="py-3 px-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap gap-1 mb-1">
                      {img.repoTags.length > 0 ? (
                        img.repoTags.map((tag) => (
                          <Badge key={tag} variant="secondary" className="font-mono text-xs">
                            {tag}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground italic">&lt;none&gt;</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span className="font-mono">{img.id.slice(7, 19)}</span>
                      <span>{formatBytes(img.size)}</span>
                      <span>{timeAgo(img.created)}</span>
                      {img.architecture && <span>{img.architecture}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-red-400"
                      onClick={() => {
                        if (confirm(`Remove ${img.repoTags[0] ?? img.id.slice(7, 19)}?`)) {
                          removeMutation.mutate({ id: img.id, force: false });
                        }
                      }}
                      title="Remove image"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
