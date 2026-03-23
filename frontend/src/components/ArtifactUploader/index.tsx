import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileArchive, Binary, Loader2, CheckCircle, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn, formatBytes } from '@/lib/utils';
import type { ArtifactAnalysis } from '@docker-toolkit/types';
import { analyzeArtifact } from '@/lib/api';

interface Props {
  onAnalyzed: (analysis: ArtifactAnalysis) => void;
}

export function ArtifactUploader({ onAnalyzed }: Props) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysis, setAnalysis] = useState<ArtifactAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setAnalysis(null);
    setProgress(0);

    try {
      const result = await analyzeArtifact(file, setProgress);
      setAnalysis(result.analysis);
      onAnalyzed(result.analysis);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }, [onAnalyzed]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    maxSize: 500 * 1024 * 1024,
    accept: {
      'application/zip': ['.zip'],
      'application/x-tar': ['.tar', '.tgz', '.tar.gz', '.tar.bz2', '.tar.xz'],
      'application/java-archive': ['.jar', '.war'],
      'application/x-deb': ['.deb'],
      'application/x-rpm': ['.rpm'],
      'application/octet-stream': ['.appimage', '.whl', '.gem', ''],
    },
  });

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={cn(
          'relative flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed transition-colors cursor-pointer',
          isDragActive
            ? 'border-primary bg-primary/5'
            : 'border-border hover:border-primary/50 hover:bg-muted/30'
        )}
      >
        <input {...getInputProps()} />

        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">
              {progress < 100 ? `Uploading... ${progress}%` : 'Analyzing artifact...'}
            </p>
            <div className="w-48 bg-secondary rounded-full h-1.5">
              <div
                className="bg-primary h-1.5 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-3 mb-3">
              <FileArchive className="h-8 w-8 text-muted-foreground" />
              <Binary className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium text-center">
              {isDragActive ? 'Drop your artifact here' : 'Drag & drop your binary or archive'}
            </p>
            <p className="text-xs text-muted-foreground mt-1 text-center">
              Supports: .zip, .tar.gz, .jar, .war, .deb, .rpm, .AppImage, .whl, raw binaries
            </p>
            <p className="text-xs text-muted-foreground">Max 500MB</p>
            <Button variant="outline" size="sm" className="mt-3 gap-2 pointer-events-none">
              <Upload className="h-3.5 w-3.5" />
              Browse files
            </Button>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-red-400 bg-red-400/10 border border-red-400/30 rounded-md p-3">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {analysis && <ArtifactAnalysisCard analysis={analysis} />}
    </div>
  );
}

function ArtifactAnalysisCard({ analysis }: { analysis: ArtifactAnalysis }) {
  return (
    <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <CheckCircle className="h-4 w-4 text-green-400" />
        <span className="text-sm font-medium text-green-400">Artifact Analyzed</span>
        <span className="ml-auto text-xs text-muted-foreground">
          {formatBytes(analysis.sizeBytes)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
        <div>
          <span className="text-muted-foreground">Type:</span>{' '}
          <Badge variant="secondary" className="text-xs">{analysis.artifactType}</Badge>
        </div>
        <div>
          <span className="text-muted-foreground">Language:</span>{' '}
          <span className="text-foreground">{analysis.detectedLanguage}</span>
        </div>
        <div>
          <span className="text-muted-foreground">OS:</span>{' '}
          <span className="text-foreground">{analysis.targetOS}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Arch:</span>{' '}
          <span className="text-foreground">{analysis.targetArch}</span>
        </div>
        {analysis.entrypoint && (
          <div className="col-span-2">
            <span className="text-muted-foreground">Entrypoint:</span>{' '}
            <code className="text-primary font-mono">{analysis.entrypoint}</code>
          </div>
        )}
        {analysis.exposedPorts.length > 0 && (
          <div className="col-span-2">
            <span className="text-muted-foreground">Ports:</span>{' '}
            {analysis.exposedPorts.map((p) => (
              <Badge key={p} variant="info" className="text-xs mr-1">{p}</Badge>
            ))}
          </div>
        )}
        {analysis.runtimeRequired && (
          <div>
            <span className="text-muted-foreground">Runtime:</span>{' '}
            <span className="text-foreground">{analysis.runtimeRequired}</span>
          </div>
        )}
        {analysis.staticBinary && (
          <div>
            <Badge variant="success" className="text-xs">Static binary → scratch image</Badge>
          </div>
        )}
      </div>

      {analysis.frameworkSignals.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {analysis.frameworkSignals.map((s) => (
            <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
          ))}
        </div>
      )}
    </div>
  );
}
