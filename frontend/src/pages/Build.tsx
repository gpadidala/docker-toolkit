import React, { useState, useRef } from 'react';
import { Hammer, Play, Tag, Lock, CheckCircle, XCircle, FolderOpen, GitBranch, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BuildTerminal } from '@/components/BuildTerminal';
import { DockerfileEditor } from '@/components/DockerfileEditor';
import { useDockerStore } from '@/store/docker.store';
import { formatBytes, formatDuration } from '@/lib/utils';
import { cn } from '@/lib/utils';

export function BuildPage() {
  const {
    currentGeneration,
    hitlState,
    approvalToken,
    buildLogs,
    appendBuildLog,
    clearBuildLogs,
    setLastBuiltTag,
    setHitlState,
  } = useDockerStore();

  const [tag, setTag] = useState('my-app:latest');
  const [building, setBuilding] = useState(false);
  const [buildResult, setBuildResult] = useState<{
    success: boolean;
    imageId?: string;
    duration?: number;
    size?: number;
    error?: string;
  } | null>(null);

  // Build context
  const [contextMode, setContextMode] = useState<'none' | 'zip' | 'git'>('none');
  const [contextFile, setContextFile] = useState<File | null>(null);
  const [gitUrl, setGitUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isApproved = hitlState === 'APPROVED' || hitlState === 'BUILD_COMPLETE' || hitlState === 'PUSH_READY';

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) setContextFile(file);
  };

  const handleBuild = async () => {
    if (!currentGeneration?.dockerfile || !isApproved) return;

    clearBuildLogs();
    setBuilding(true);
    setBuildResult(null);

    try {
      // Always use FormData so multer can parse the optional context file
      const formData = new FormData();
      formData.append('dockerfile', currentGeneration.dockerfile);
      formData.append('tag', tag);
      if (approvalToken) formData.append('approvalToken', approvalToken);
      if (contextMode === 'git' && gitUrl.trim()) formData.append('gitUrl', gitUrl.trim());
      if (contextMode === 'zip' && contextFile) formData.append('context', contextFile);

      const response = await fetch('/api/build', {
        method: 'POST',
        body: formData,
        // No Content-Type header — browser sets multipart/form-data boundary automatically
      });

      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === 'log') {
              appendBuildLog(event.content);
            } else if (event.type === 'complete') {
              setBuildResult(event.result);
              if (event.result.success) {
                setLastBuiltTag(tag);
                setHitlState('BUILD_COMPLETE');
              }
            } else if (event.type === 'error') {
              setBuildResult({ success: false, error: event.error });
            }
          } catch { /* skip */ }
        }
      }
    } catch (err) {
      setBuildResult({ success: false, error: (err as Error).message });
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="shrink-0">
        <h1 className="text-xl font-semibold">Build Image</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Build, tag, and validate your Docker image locally
        </p>
      </div>

      {!currentGeneration && (
        <div className="flex items-center justify-center flex-1 text-muted-foreground text-sm border-2 border-dashed border-border rounded-xl">
          Generate a Dockerfile first on the Generate page
        </div>
      )}

      {currentGeneration && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">
          {/* Left: Config */}
          <div className="space-y-4 overflow-y-auto">

            {/* Build Config Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Tag className="h-4 w-4" />
                  Build Configuration
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">Image Tag</label>
                  <Input
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    placeholder="my-app:latest"
                    className="font-mono text-sm"
                    disabled={building}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant={isApproved ? 'success' : 'warning'} className="gap-1 text-xs">
                    {isApproved ? (
                      <><CheckCircle className="h-3 w-3" /> HITL Approved</>
                    ) : (
                      <><Lock className="h-3 w-3" /> Pending Review</>
                    )}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Build Context Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FolderOpen className="h-4 w-4" />
                  Build Context
                  <Badge variant="secondary" className="text-xs font-normal">optional</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  If your Dockerfile has <code className="font-mono bg-muted px-1 rounded">COPY</code> or <code className="font-mono bg-muted px-1 rounded">ADD</code> instructions, provide your project files here.
                </p>

                <Tabs value={contextMode} onValueChange={(v) => setContextMode(v as 'none' | 'zip' | 'git')}>
                  <TabsList className="w-full grid grid-cols-3 h-8">
                    <TabsTrigger value="none" className="text-xs">No Context</TabsTrigger>
                    <TabsTrigger value="zip" className="text-xs gap-1">
                      <Upload className="h-3 w-3" /> Upload ZIP
                    </TabsTrigger>
                    <TabsTrigger value="git" className="text-xs gap-1">
                      <GitBranch className="h-3 w-3" /> Git URL
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="none">
                    <p className="text-xs text-muted-foreground pt-2">
                      Build with Dockerfile only — works for base images, scratch builds, or images that download everything at build time.
                    </p>
                  </TabsContent>

                  <TabsContent value="zip" className="pt-2">
                    <div
                      className={cn(
                        'border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors',
                        isDragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50',
                        contextFile ? 'border-green-500/50 bg-green-500/5' : ''
                      )}
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {contextFile ? (
                        <div className="flex items-center justify-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-400" />
                          <span className="text-sm font-medium text-green-400">{contextFile.name}</span>
                          <span className="text-xs text-muted-foreground">({Math.round(contextFile.size / 1024)} KB)</span>
                          <button
                            type="button"
                            className="ml-1 text-muted-foreground hover:text-foreground"
                            onClick={(e) => { e.stopPropagation(); setContextFile(null); }}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <Upload className="h-6 w-6 mx-auto text-muted-foreground" />
                          <p className="text-xs text-muted-foreground">
                            Drop your project ZIP here or click to browse
                          </p>
                          <p className="text-xs text-muted-foreground/60">
                            Supports .zip, .tar.gz, .tgz (max 500 MB)
                          </p>
                        </div>
                      )}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".zip,.tar,.tar.gz,.tgz,.tar.bz2"
                      onChange={(e) => e.target.files?.[0] && setContextFile(e.target.files[0])}
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Zip your project folder (e.g. <code className="font-mono bg-muted px-1 rounded">cd myapp && zip -r ../myapp.zip .</code>)
                    </p>
                  </TabsContent>

                  <TabsContent value="git" className="pt-2 space-y-2">
                    <Input
                      value={gitUrl}
                      onChange={(e) => setGitUrl(e.target.value)}
                      placeholder="https://github.com/your-org/your-repo.git"
                      className="font-mono text-sm"
                      disabled={building}
                    />
                    <p className="text-xs text-muted-foreground">
                      The repo will be cloned (<code className="font-mono bg-muted px-1 rounded">--depth 1</code>) into the build context. Your Dockerfile runs against this repo's files.
                    </p>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* Build Button */}
            <Button
              onClick={handleBuild}
              disabled={!isApproved || building || !tag.trim() || (contextMode === 'git' && !gitUrl.trim())}
              className="w-full gap-2"
            >
              {building ? (
                <><Hammer className="h-4 w-4 animate-bounce" /> Building...</>
              ) : (
                <><Play className="h-4 w-4" /> Build Image</>
              )}
            </Button>

            {/* Build Result */}
            {buildResult && (
              <Card className={buildResult.success ? 'border-green-500/30' : 'border-red-500/30'}>
                <CardContent className="pt-4 space-y-2">
                  <div className="flex items-center gap-2">
                    {buildResult.success ? (
                      <CheckCircle className="h-4 w-4 text-green-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400" />
                    )}
                    <span className="text-sm font-medium">
                      {buildResult.success ? 'Build successful' : 'Build failed'}
                    </span>
                  </div>
                  {buildResult.success && (
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      {buildResult.imageId && (
                        <div>
                          <span className="text-foreground">Image ID:</span>{' '}
                          <code className="font-mono">{buildResult.imageId?.slice(7, 19)}</code>
                        </div>
                      )}
                      {buildResult.duration && (
                        <div>
                          <span className="text-foreground">Duration:</span>{' '}
                          {formatDuration(buildResult.duration)}
                        </div>
                      )}
                      {buildResult.size && (
                        <div>
                          <span className="text-foreground">Size:</span>{' '}
                          {formatBytes(buildResult.size)}
                        </div>
                      )}
                    </div>
                  )}
                  {buildResult.error && (
                    <p className="text-xs text-red-400">{buildResult.error}</p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Dockerfile preview */}
            <div>
              <h3 className="text-sm font-medium mb-2">Dockerfile</h3>
              <DockerfileEditor
                value={currentGeneration.dockerfile}
                readonly
                lintIssues={currentGeneration.lintIssues}
                height="220px"
              />
            </div>
          </div>

          {/* Right: Terminal */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium">Build Output</h3>
            <BuildTerminal logs={buildLogs} height={500} />
          </div>
        </div>
      )}
    </div>
  );
}
