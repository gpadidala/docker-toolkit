import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PlainEnglishInput } from '@/components/PlainEnglishInput';
import { ArtifactUploader } from '@/components/ArtifactUploader';
import { DockerfileEditor } from '@/components/DockerfileEditor';
import { HITLReview } from '@/components/HITLReview';
import { useDockerStore } from '@/store/docker.store';
import { generateDockerfile, generateFromArtifact } from '@/lib/api';
import { Download, Copy, Check, Hammer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ArtifactAnalysis } from '@docker-toolkit/types';

export function GeneratePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [artifactAnalysis, setArtifactAnalysis] = useState<ArtifactAnalysis | null>(null);

  const {
    currentGeneration,
    setCurrentGeneration,
    hitlState,
    hitlChecklist,
    resetHitl,
  } = useDockerStore();

  const handleGenerate = async (input: string) => {
    setLoading(true);
    try {
      const result = await generateDockerfile({ input });
      setCurrentGeneration(result);
      // Initialize checklist
      useDockerStore.setState({ hitlChecklist: result.hitlChecklist, hitlState: 'PENDING_REVIEW', approvalToken: null });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleArtifactGenerate = async (analysis: ArtifactAnalysis) => {
    setArtifactAnalysis(analysis);
    setLoading(true);
    try {
      const result = await generateFromArtifact(analysis);
      setCurrentGeneration(result);
      useDockerStore.setState({ hitlChecklist: result.hitlChecklist, hitlState: 'PENDING_REVIEW', approvalToken: null });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDockerfileChange = (content: string) => {
    if (currentGeneration) {
      setCurrentGeneration({ ...currentGeneration, dockerfile: content });
      resetHitl();
    }
  };

  const handleCopy = async () => {
    if (!currentGeneration?.dockerfile) return;
    await navigator.clipboard.writeText(currentGeneration.dockerfile);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!currentGeneration?.dockerfile) return;
    const blob = new Blob([currentGeneration.dockerfile], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Dockerfile';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isApproved = hitlState === 'APPROVED' || hitlState === 'BUILD_COMPLETE' || hitlState === 'PUSH_READY';

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-semibold">Generate Dockerfile</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Describe your app or upload an artifact — get a production-ready Dockerfile instantly
          </p>
        </div>
        {currentGeneration && (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {currentGeneration.provider} · {currentGeneration.estimatedSize}
            </Badge>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">
        {/* Left: Input */}
        <div className="space-y-4 overflow-y-auto">
          <Card>
            <CardContent className="pt-6">
              <Tabs defaultValue="text">
                <TabsList className="mb-4">
                  <TabsTrigger value="text">Plain English</TabsTrigger>
                  <TabsTrigger value="artifact">Upload Artifact</TabsTrigger>
                </TabsList>

                <TabsContent value="text">
                  <PlainEnglishInput
                    onGenerate={handleGenerate}
                    loading={loading}
                  />
                </TabsContent>

                <TabsContent value="artifact">
                  <ArtifactUploader onAnalyzed={handleArtifactGenerate} />
                  {artifactAnalysis && !loading && currentGeneration && (
                    <p className="text-xs text-muted-foreground mt-3">
                      Dockerfile generated from artifact. Review on the right.
                    </p>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* HITL Review */}
          {currentGeneration && (
            <HITLReview
              generationId={currentGeneration.generationId}
              checksum={currentGeneration.checksum}
              onApproved={() => {}}
            />
          )}

          {/* Build button */}
          {currentGeneration && (
            <Button
              className="w-full gap-2"
              disabled={!isApproved}
              onClick={() => navigate('/build')}
            >
              <Hammer className="h-4 w-4" />
              {isApproved ? 'Proceed to Build' : 'Approve first to build'}
            </Button>
          )}
        </div>

        {/* Right: Dockerfile editor */}
        <div className="flex flex-col gap-3 overflow-y-auto">
          {currentGeneration ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Generated Dockerfile</h3>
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

              <DockerfileEditor
                value={currentGeneration.dockerfile}
                onChange={handleDockerfileChange}
                lintIssues={currentGeneration.lintIssues}
                height="350px"
                showDecisions
                decisions={currentGeneration.decisions}
              />

              {currentGeneration.warnings.length > 0 && (
                <Card className="border-yellow-500/30 bg-yellow-500/5">
                  <CardContent className="pt-4 text-xs text-yellow-400 space-y-1">
                    {currentGeneration.warnings.map((w, i) => (
                      <p key={i}>⚠ {w}</p>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm border-2 border-dashed border-border rounded-xl">
              Generated Dockerfile will appear here
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
