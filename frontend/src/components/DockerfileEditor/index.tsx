import React, { useRef, useEffect } from 'react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { AlertTriangle, CheckCircle, XCircle, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { LintIssue } from '@docker-toolkit/types';

interface Props {
  value: string;
  onChange?: (value: string) => void;
  readonly?: boolean;
  lintIssues?: LintIssue[];
  height?: string;
  showDecisions?: boolean;
  decisions?: Array<{ instruction: string; rationale: string }>;
}

export function DockerfileEditor({
  value,
  onChange,
  readonly = false,
  lintIssues = [],
  height = '400px',
  showDecisions = false,
  decisions = [],
}: Props) {
  const monacoRef = useRef<Monaco | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  const errors = lintIssues.filter((i) => i.level === 'error');
  const warnings = lintIssues.filter((i) => i.level === 'warning');

  function handleEditorDidMount(
    editor: Parameters<OnMount>[0],
    monaco: Monaco
  ) {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Register Dockerfile language
    monaco.languages.register({ id: 'dockerfile' });
    monaco.languages.setMonarchTokensProvider('dockerfile', {
      tokenizer: {
        root: [
          [/^(FROM|RUN|CMD|LABEL|EXPOSE|ENV|ADD|COPY|ENTRYPOINT|VOLUME|USER|WORKDIR|ARG|ONBUILD|STOPSIGNAL|HEALTHCHECK|SHELL)\b/, 'keyword'],
          [/#.*$/, 'comment'],
          [/"[^"]*"/, 'string'],
          [/\$\{[^}]+\}/, 'variable'],
          [/\$[A-Z_]+/, 'variable'],
        ],
      },
    });

    // Apply lint markers
    updateMarkers(monaco, editor, lintIssues);
  }

  function updateMarkers(
    monaco: Monaco,
    editor: Parameters<OnMount>[0],
    issues: LintIssue[]
  ) {
    const model = editor.getModel();
    if (!model) return;

    const markers = issues.map((issue) => ({
      startLineNumber: issue.line ?? 1,
      startColumn: issue.column ?? 1,
      endLineNumber: issue.line ?? 1,
      endColumn: 1000,
      message: `[${issue.code}] ${issue.message}`,
      severity:
        issue.level === 'error'
          ? monaco.MarkerSeverity.Error
          : issue.level === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
    }));

    monaco.editor.setModelMarkers(model, 'hadolint', markers);
  }

  useEffect(() => {
    if (monacoRef.current && editorRef.current) {
      updateMarkers(monacoRef.current, editorRef.current, lintIssues);
    }
  }, [lintIssues]);

  return (
    <div className="space-y-3">
      {/* Lint status bar */}
      <div className="flex items-center gap-3 px-3 py-2 rounded-md bg-card border border-border text-xs">
        <span className="text-muted-foreground font-medium">hadolint</span>
        {lintIssues.length === 0 ? (
          <Badge variant="success" className="gap-1">
            <CheckCircle className="h-3 w-3" />
            No issues
          </Badge>
        ) : (
          <>
            {errors.length > 0 && (
              <Badge variant="error" className="gap-1">
                <XCircle className="h-3 w-3" />
                {errors.length} error{errors.length > 1 ? 's' : ''}
              </Badge>
            )}
            {warnings.length > 0 && (
              <Badge variant="warning" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                {warnings.length} warning{warnings.length > 1 ? 's' : ''}
              </Badge>
            )}
          </>
        )}
        <span className="ml-auto text-muted-foreground">Dockerfile</span>
      </div>

      {/* Monaco Editor */}
      <div className="rounded-md overflow-hidden border border-border">
        <Editor
          height={height}
          defaultLanguage="dockerfile"
          value={value}
          onChange={(val) => onChange?.(val ?? '')}
          theme="vs-dark"
          options={{
            readOnly: readonly,
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: '"JetBrains Mono", "Fira Code", monospace',
            lineNumbers: 'on',
            wordWrap: 'on',
            scrollBeyondLastLine: false,
            renderWhitespace: 'boundary',
            tabSize: 2,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
          }}
          onMount={handleEditorDidMount}
        />
      </div>

      {/* Lint issues list */}
      {lintIssues.length > 0 && (
        <ScrollArea className="max-h-40 rounded-md border border-border bg-card p-3">
          <div className="space-y-1.5">
            {lintIssues.map((issue, i) => (
              <div key={i} className="flex items-start gap-2 text-xs">
                {issue.level === 'error' ? (
                  <XCircle className="h-3.5 w-3.5 text-red-400 mt-0.5 shrink-0" />
                ) : issue.level === 'warning' ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-yellow-400 mt-0.5 shrink-0" />
                ) : (
                  <Info className="h-3.5 w-3.5 text-blue-400 mt-0.5 shrink-0" />
                )}
                <span className="text-muted-foreground">
                  <span className="text-foreground font-mono">{issue.code}</span>
                  {issue.line && <span className="text-muted-foreground"> L{issue.line}</span>}
                  {': '}
                  {issue.message}
                </span>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}

      {/* Decisions panel */}
      {showDecisions && decisions.length > 0 && (
        <div className="rounded-md border border-border bg-card p-4 space-y-2">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            AI Decisions
          </h4>
          <div className="space-y-2">
            {decisions.map((d, i) => (
              <div key={i} className="text-xs space-y-0.5">
                <code className="text-primary font-mono">{d.instruction}</code>
                <p className="text-muted-foreground pl-2">{d.rationale}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
