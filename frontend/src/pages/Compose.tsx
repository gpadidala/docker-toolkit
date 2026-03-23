import React, { useState } from 'react';
import { FileCode2, Wand2, Loader2, Copy, Check, Download } from 'lucide-react';
import Editor from '@monaco-editor/react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { generateCompose } from '@/lib/api';

export function ComposePage() {
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ compose: string; services: string[]; warnings: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [compose, setCompose] = useState('');

  const handleGenerate = async () => {
    if (!description.trim()) return;
    setLoading(true);
    try {
      const r = await generateCompose(description);
      setResult(r);
      setCompose(r.compose);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(compose);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([compose], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'docker-compose.yml';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="shrink-0">
        <h1 className="text-xl font-semibold">Docker Compose Generator</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Describe your multi-service stack and get a production-ready docker-compose.yml
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">
        {/* Input */}
        <div className="space-y-4">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Next.js frontend on port 3000, FastAPI backend on port 8000, PostgreSQL 16, Redis 7, Nginx reverse proxy. Backend needs DATABASE_URL and REDIS_URL. All services restart on failure."
                className="min-h-[160px] text-sm resize-none"
                disabled={loading}
              />
              <Button
                onClick={handleGenerate}
                disabled={!description.trim() || loading}
                className="w-full gap-2"
              >
                {loading ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Generating...</>
                ) : (
                  <><Wand2 className="h-4 w-4" /> Generate docker-compose.yml</>
                )}
              </Button>
            </CardContent>
          </Card>

          {result?.services && result.services.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-2">Detected services:</p>
              <div className="flex flex-wrap gap-1.5">
                {result.services.map((s) => (
                  <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                ))}
              </div>
            </div>
          )}

          {result?.warnings && result.warnings.length > 0 && (
            <div className="text-xs text-yellow-400 space-y-1 bg-yellow-400/10 border border-yellow-400/30 rounded-md p-3">
              {result.warnings.map((w, i) => <p key={i}>⚠ {w}</p>)}
            </div>
          )}
        </div>

        {/* Editor */}
        <div className="flex flex-col gap-3 min-h-0">
          {result ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-muted-foreground" />
                  docker-compose.yml
                </h3>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={handleCopy} className="gap-1.5 text-xs">
                    {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleDownload} className="gap-1.5 text-xs">
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                </div>
              </div>
              <div className="rounded-md overflow-hidden border border-border flex-1">
                <Editor
                  height="100%"
                  defaultLanguage="yaml"
                  value={compose}
                  onChange={(val) => setCompose(val ?? '')}
                  theme="vs-dark"
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    fontFamily: '"JetBrains Mono", monospace',
                    wordWrap: 'on',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    padding: { top: 12 },
                  }}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center flex-1 text-muted-foreground text-sm border-2 border-dashed border-border rounded-xl">
              Generated docker-compose.yml will appear here
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
