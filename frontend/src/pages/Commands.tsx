import React, { useState } from 'react';
import { Terminal, Send, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { explainCommand } from '@/lib/api';

const EXAMPLE_COMMANDS = [
  'docker build -t myapp:latest --no-cache .',
  'docker run -d -p 8080:8080 --name myapp myapp:latest',
  'docker exec -it myapp sh',
  'docker system prune -af --volumes',
  'docker buildx build --platform linux/amd64,linux/arm64 -t myapp:multi --push .',
  'docker save myapp:latest | gzip > myapp.tar.gz',
  'docker stats --no-stream',
  'docker inspect myapp | jq .[0].NetworkSettings',
];

export function CommandsPage() {
  const [command, setCommand] = useState('');
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(false);

  const handleExplain = async (cmd: string) => {
    setCommand(cmd);
    setLoading(true);
    try {
      const result = await explainCommand(cmd);
      setExplanation(result);
    } catch { /* skip */ } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col gap-4 p-6 overflow-y-auto">
      <div className="shrink-0">
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Terminal className="h-5 w-5" />
          Command Reference
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Paste any Docker command to get a detailed AI explanation
        </p>
      </div>

      <div className="flex gap-3">
        <Input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder="docker build -t myapp:latest ."
          className="font-mono text-sm flex-1"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && command.trim()) handleExplain(command.trim());
          }}
        />
        <Button
          onClick={() => handleExplain(command.trim())}
          disabled={!command.trim() || loading}
          className="gap-2 shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Explain
        </Button>
      </div>

      {/* Example commands */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Click a command to explain:</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              onClick={() => handleExplain(cmd)}
              className="px-3 py-1.5 rounded-md text-xs font-mono border border-border hover:border-primary/50 hover:bg-primary/5 text-muted-foreground hover:text-foreground transition-colors text-left"
            >
              {cmd.slice(0, 50)}{cmd.length > 50 ? '…' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Explanation */}
      {explanation && (
        <Card className="flex-1">
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground mb-3 font-mono bg-muted/50 rounded-md p-3">
              $ {command}
            </div>
            <div className="prose prose-invert prose-sm max-w-none">
              <pre className="whitespace-pre-wrap text-sm text-foreground leading-relaxed">
                {explanation}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
