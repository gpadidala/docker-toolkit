import Anthropic from '@anthropic-ai/sdk';
import type { LLMPrompt, LLMResponse, ModelInfo, ConnectionStatus } from '@docker-toolkit/types';
import { BaseProvider } from '../llm.provider';
import { config } from '../../../config';

const COST_PER_1K: Record<string, { input: number; output: number }> = {
  'claude-opus-4': { input: 0.015, output: 0.075 },
  'claude-sonnet-4-6': { input: 0.003, output: 0.015 },
  'claude-haiku-4-5-20251001': { input: 0.00025, output: 0.00125 },
};

export class AnthropicProvider extends BaseProvider {
  readonly id = 'anthropic' as const;
  readonly displayName: string;
  readonly tier = 'cloud' as const;
  readonly supportsStreaming = true;
  readonly supportsJSON = false;

  private client: Anthropic;
  private model: string;

  constructor(
    apiKey = config.llm.anthropic.apiKey,
    model = config.llm.anthropic.model
  ) {
    super();
    this.model = model;
    this.displayName = `Anthropic (${model})`;
    this.client = new Anthropic({ apiKey });
  }

  async testConnection(): Promise<ConnectionStatus> {
    const start = Date.now();
    try {
      await this.client.messages.create({
        model: this.model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'ping' }],
      });
      return { connected: true, latencyMs: Date.now() - start };
    } catch (err) {
      return { connected: false, error: (err as Error).message };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    return [
      { id: 'claude-opus-4', name: 'Claude Opus 4', contextLength: 200000 },
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', contextLength: 200000 },
      { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', contextLength: 200000 },
    ];
  }

  async generate(prompt: LLMPrompt): Promise<LLMResponse> {
    const start = Date.now();
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: prompt.maxTokens ?? 4096,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
    });

    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    this.trackUsage(inputTokens, outputTokens);

    const content =
      response.content[0]?.type === 'text' ? response.content[0].text : '';

    return {
      content,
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
      const stream = await this.client.messages.stream({
        model: this.model,
        max_tokens: prompt.maxTokens ?? 4096,
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      });

      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta'
        ) {
          onChunk(event.delta.text);
        }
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
