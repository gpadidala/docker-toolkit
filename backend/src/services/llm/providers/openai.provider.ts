import OpenAI from 'openai';
import type { LLMPrompt, LLMResponse, ModelInfo, ConnectionStatus } from '@docker-toolkit/types';
import { BaseProvider } from '../llm.provider';
import { config } from '../../../config';

const COST_PER_1K = {
  'gpt-4o': { input: 0.0025, output: 0.01 },
  'gpt-4o-mini': { input: 0.00015, output: 0.0006 },
  'gpt-4-turbo': { input: 0.01, output: 0.03 },
  'gpt-3.5-turbo': { input: 0.0005, output: 0.0015 },
} as Record<string, { input: number; output: number }>;

export class OpenAIProvider extends BaseProvider {
  readonly id = 'openai' as const;
  readonly displayName: string;
  readonly tier = 'cloud' as const;
  readonly supportsStreaming = true;
  readonly supportsJSON = true;

  private client: OpenAI;
  private model: string;

  constructor(
    apiKey = config.llm.openai.apiKey,
    model = config.llm.openai.model,
    baseUrl = config.llm.openai.baseUrl,
    displayName?: string
  ) {
    super();
    this.model = model;
    this.displayName = displayName ?? `OpenAI (${model})`;
    this.client = new OpenAI({ apiKey, baseURL: baseUrl });
  }

  async testConnection(): Promise<ConnectionStatus> {
    const start = Date.now();
    try {
      const models = await this.client.models.list();
      return {
        connected: true,
        latencyMs: Date.now() - start,
        models: models.data.slice(0, 20).map((m) => ({ id: m.id, name: m.id })),
      };
    } catch (err) {
      return { connected: false, error: (err as Error).message };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    const models = await this.client.models.list();
    return models.data
      .filter((m) => m.id.startsWith('gpt') || m.id.startsWith('o1'))
      .map((m) => ({ id: m.id, name: m.id }));
  }

  async generate(prompt: LLMPrompt): Promise<LLMResponse> {
    const start = Date.now();
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      temperature: prompt.temperature ?? 0.2,
      max_tokens: prompt.maxTokens ?? 4096,
      ...(prompt.responseFormat === 'json'
        ? { response_format: { type: 'json_object' } }
        : {}),
    });

    const inputTokens = response.usage?.prompt_tokens ?? 0;
    const outputTokens = response.usage?.completion_tokens ?? 0;
    this.trackUsage(inputTokens, outputTokens);

    return {
      content: response.choices[0]?.message?.content ?? '',
      model: this.model,
      provider: this.id,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - start,
      cost: this.estimateCost(inputTokens + outputTokens),
    };
  }

  async stream(
    prompt: LLMPrompt,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError?: (err: Error) => void
  ): Promise<void> {
    try {
      const stream = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
        temperature: prompt.temperature ?? 0.2,
        max_tokens: prompt.maxTokens ?? 4096,
        stream: true,
      });

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) onChunk(delta);
      }
      onDone();
    } catch (err) {
      if (onError) onError(err as Error);
      else throw err;
    }
  }

  estimateCost(tokens: number): number {
    const rates = COST_PER_1K[this.model];
    if (!rates) return 0;
    return (tokens / 1000) * ((rates.input + rates.output) / 2);
  }
}
