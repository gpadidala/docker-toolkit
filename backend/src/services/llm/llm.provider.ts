import type {
  LLMProviderId,
  LLMTier,
  LLMPrompt,
  LLMResponse,
  ModelInfo,
  ConnectionStatus,
  TokenUsage,
} from '@docker-toolkit/types';

export interface LLMProvider {
  readonly id: LLMProviderId;
  readonly displayName: string;
  readonly tier: LLMTier;
  readonly supportsStreaming: boolean;
  readonly supportsJSON: boolean;

  testConnection(): Promise<ConnectionStatus>;
  listModels(): Promise<ModelInfo[]>;
  generate(prompt: LLMPrompt): Promise<LLMResponse>;
  stream(
    prompt: LLMPrompt,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError?: (err: Error) => void
  ): Promise<void>;
  getUsage(): TokenUsage;
  estimateCost(tokens: number): number;
}

export abstract class BaseProvider implements LLMProvider {
  abstract readonly id: LLMProviderId;
  abstract readonly displayName: string;
  abstract readonly tier: LLMTier;
  abstract readonly supportsStreaming: boolean;
  abstract readonly supportsJSON: boolean;

  protected usage: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  abstract testConnection(): Promise<ConnectionStatus>;
  abstract listModels(): Promise<ModelInfo[]>;
  abstract generate(prompt: LLMPrompt): Promise<LLMResponse>;
  abstract stream(
    prompt: LLMPrompt,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError?: (err: Error) => void
  ): Promise<void>;

  getUsage(): TokenUsage {
    return { ...this.usage };
  }

  estimateCost(_tokens: number): number {
    return 0; // Override in cloud providers
  }

  protected trackUsage(inputTokens: number, outputTokens: number): void {
    this.usage.inputTokens += inputTokens;
    this.usage.outputTokens += outputTokens;
    this.usage.totalTokens += inputTokens + outputTokens;
  }
}
