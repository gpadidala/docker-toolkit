import React, { useState } from 'react';
import { Wand2, Loader2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const PROMPT_CHIPS = [
  'Python FastAPI app on port 8000',
  'Node.js Express API with TypeScript',
  'React app served by Nginx',
  'Go binary (static, minimal)',
  'Java Spring Boot JAR',
  'Next.js 14 production build',
  'PostgreSQL 16 with custom config',
  'ML model serving with GPU (CUDA)',
];

interface Props {
  onGenerate: (input: string) => void;
  loading: boolean;
  disabled?: boolean;
}

export function PlainEnglishInput({ onGenerate, loading, disabled }: Props) {
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !loading) {
      onGenerate(input.trim());
    }
  };

  const handleChipClick = (chip: string) => {
    setInput(chip);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Wand2 className="h-4 w-4 text-primary" />
        <span className="text-sm font-medium text-muted-foreground">
          Describe your container in plain English
        </span>
      </div>

      {/* Quick prompt chips */}
      <div className="flex flex-wrap gap-2">
        {PROMPT_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => handleChipClick(chip)}
            className={cn(
              'px-3 py-1 rounded-full text-xs border transition-colors',
              input === chip
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
            )}
          >
            {chip}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. Python 3.12 FastAPI app, port 8000, requires ffmpeg and libpq, production-optimized"
          className="min-h-[100px] font-mono text-sm resize-none bg-card border-border focus:border-primary"
          disabled={loading || disabled}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              handleSubmit(e);
            }
          }}
        />

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {input.length > 0 ? `${input.length} chars · ` : ''}
            Press Cmd+Enter to generate
          </span>
          <Button
            type="submit"
            disabled={!input.trim() || loading || disabled}
            className="gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                Generate Dockerfile
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
