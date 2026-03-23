import type { LLMPrompt, LLMResponse, ModelInfo, ConnectionStatus } from '@docker-toolkit/types';
import { BaseProvider } from '../llm.provider';
import { config } from '../../../config';
import { logger } from '../../../logger';

interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
}

interface OllamaChatResponse {
  model: string;
  message: { role: string; content: string };
  done: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
}

export class OllamaProvider extends BaseProvider {
  readonly id = 'ollama' as const;
  readonly displayName = 'Ollama (Local)';
  readonly tier = 'local' as const;
  readonly supportsStreaming = true;
  readonly supportsJSON = true;

  private baseUrl: string;
  private model: string;

  constructor(
    baseUrl = config.llm.ollama.baseUrl,
    model = config.llm.ollama.model
  ) {
    super();
    this.baseUrl = baseUrl;
    this.model = model;
  }

  async testConnection(): Promise<ConnectionStatus> {
    const start = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      if (!response.ok) {
        return { connected: false, error: `HTTP ${response.status}` };
      }
      const data = (await response.json()) as { models: OllamaModel[] };
      const latencyMs = Date.now() - start;
      return {
        connected: true,
        latencyMs,
        models: (data.models || []).map((m: OllamaModel) => ({
          id: m.name,
          name: m.name,
        })),
      };
    } catch (err) {
      return { connected: false, error: (err as Error).message };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      const data = (await response.json()) as { models: OllamaModel[] };
      return (data.models || []).map((m: OllamaModel) => ({ id: m.name, name: m.name }));
    } catch {
      return [];
    }
  }

  async generate(prompt: LLMPrompt): Promise<LLMResponse> {
    const start = Date.now();
    const body = {
      model: this.model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      stream: false,
      options: {
        temperature: prompt.temperature ?? 0.2,
        num_predict: Math.min(prompt.maxTokens ?? 2048, 2048), // hard cap — prevents runaway CPU inference
      },
      // Note: Ollama's JSON grammar constraint causes 500 errors on long responses.
      // We rely on prompt-based JSON instructions + parseJSONResponse fallback instead.
    };

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(600_000), // 10-minute timeout for CPU inference
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Ollama error: ${response.status} ${text}`);
    }

    const data = (await response.json()) as OllamaChatResponse;
    const inputTokens = data.prompt_eval_count ?? 0;
    const outputTokens = data.eval_count ?? 0;
    this.trackUsage(inputTokens, outputTokens);

    return {
      content: data.message.content,
      model: this.model,
      provider: this.id,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - start,
    };
  }

  async stream(
    prompt: LLMPrompt,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError?: (err: Error) => void
  ): Promise<void> {
    const body = {
      model: this.model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      stream: true,
      options: {
        temperature: prompt.temperature ?? 0.2,
        num_predict: prompt.maxTokens ?? 4096,
      },
    };

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(600_000), // 10-minute timeout for CPU inference
      });

      if (!response.ok || !response.body) {
        throw new Error(`Ollama stream error: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        for (const line of text.split('\n').filter(Boolean)) {
          try {
            const parsed = JSON.parse(line) as OllamaChatResponse;
            if (parsed.message?.content) {
              onChunk(parsed.message.content);
            }
            if (parsed.done) {
              this.trackUsage(parsed.prompt_eval_count ?? 0, parsed.eval_count ?? 0);
            }
          } catch {
            logger.debug('Failed to parse ollama stream line', { line });
          }
        }
      }
      onDone();
    } catch (err) {
      if (onError) onError(err as Error);
      else throw err;
    }
  }

  async pullModel(modelName: string, onProgress?: (status: string) => void): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName, stream: true }),
    });

    if (!response.body) throw new Error('No response body');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      for (const line of text.split('\n').filter(Boolean)) {
        try {
          const data = JSON.parse(line) as { status: string };
          if (onProgress && data.status) onProgress(data.status);
        } catch { /* skip */ }
      }
    }
  }
}
