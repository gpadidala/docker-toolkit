import React, { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';

interface Props {
  logs: string[];
  height?: number;
}

export function BuildTerminal({ logs, height = 300 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const lastLogCount = useRef(0);

  useEffect(() => {
    if (!containerRef.current || termRef.current) return;

    const term = new XTerm({
      theme: {
        background: '#030712',
        foreground: '#d1d5db',
        cursor: '#3b82f6',
        selectionBackground: '#3b82f620',
        black: '#1f2937',
        brightBlack: '#374151',
        white: '#d1d5db',
        brightWhite: '#f9fafb',
        green: '#22c55e',
        brightGreen: '#4ade80',
        yellow: '#eab308',
        brightYellow: '#facc15',
        red: '#ef4444',
        brightRed: '#f87171',
        blue: '#3b82f6',
        brightBlue: '#60a5fa',
        cyan: '#06b6d4',
        brightCyan: '#22d3ee',
      },
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      fontSize: 12,
      lineHeight: 1.4,
      cursorBlink: false,
      disableStdin: true,
      scrollback: 2000,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    const resizeObserver = new ResizeObserver(() => fitAddon.fit());
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      term.dispose();
      termRef.current = null;
    };
  }, []);

  // Write new logs
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;

    const newLogs = logs.slice(lastLogCount.current);
    for (const line of newLogs) {
      const colorized = colorizeDockerLog(line);
      term.writeln(colorized);
    }
    lastLogCount.current = logs.length;
  }, [logs]);

  return (
    <div
      ref={containerRef}
      className="rounded-md overflow-hidden border border-gray-800"
      style={{ height }}
    />
  );
}

function colorizeDockerLog(line: string): string {
  // Step indicators
  if (/^Step \d+/.test(line)) return `\x1b[36m${line}\x1b[0m`;
  // Success
  if (/Successfully (built|tagged)/.test(line)) return `\x1b[32m${line}\x1b[0m`;
  // Errors
  if (/error:/i.test(line)) return `\x1b[31m${line}\x1b[0m`;
  // Arrow (COPY, RUN output)
  if (line.startsWith(' ---')) return `\x1b[33m${line}\x1b[0m`;
  return line;
}
