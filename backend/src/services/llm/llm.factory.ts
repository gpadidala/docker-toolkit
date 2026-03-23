import type { LLMProvider } from './llm.provider';
import { OllamaProvider } from './providers/ollama.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AnthropicProvider } from './providers/anthropic.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { config } from '../../config';
import { logger } from '../../logger';

class LLMFactoryClass {
  private providers = new Map<string, LLMProvider>();
  private activeProviderId: string;

  constructor() {
    this.activeProviderId = config.llm.defaultProvider;
    this.initProviders();
  }

  private initProviders(): void {
    // Always register Ollama
    this.providers.set('ollama', new OllamaProvider());

    // Register cloud providers if keys are set
    if (config.llm.openai.apiKey) {
      this.providers.set('openai', new OpenAIProvider());
    }
    if (config.llm.anthropic.apiKey) {
      this.providers.set('anthropic', new AnthropicProvider());
    }
    if (config.llm.gemini.apiKey) {
      this.providers.set('gemini', new GeminiProvider());
    }
    if (config.llm.groq.apiKey) {
      this.providers.set(
        'groq',
        new OpenAIProvider(
          config.llm.groq.apiKey,
          config.llm.groq.model,
          'https://api.groq.com/openai/v1',
          `Groq (${config.llm.groq.model})`
        )
      );
    }
    if (config.llm.mistral.apiKey) {
      // Mistral is OpenAI-compatible
      this.providers.set(
        'mistral',
        new OpenAIProvider(
          config.llm.mistral.apiKey,
          config.llm.mistral.model,
          'https://api.mistral.ai/v1',
          `Mistral (${config.llm.mistral.model})`
        )
      );
    }
    if (config.llm.custom.baseUrl) {
      this.providers.set(
        'custom',
        new OpenAIProvider(
          config.llm.custom.apiKey,
          config.llm.custom.model,
          config.llm.custom.baseUrl,
          config.llm.custom.displayName
        )
      );
    }
  }

  getActiveProvider(): LLMProvider {
    const provider = this.providers.get(this.activeProviderId);
    if (!provider) {
      logger.warn(`Active provider "${this.activeProviderId}" not found, falling back to ollama`);
      return this.providers.get('ollama')!;
    }
    return provider;
  }

  getProvider(id: string): LLMProvider | undefined {
    return this.providers.get(id);
  }

  listProviders(): { id: string; displayName: string; tier: string; enabled: boolean }[] {
    return Array.from(this.providers.entries()).map(([id, p]) => ({
      id,
      displayName: p.displayName,
      tier: p.tier,
      enabled: true,
    }));
  }

  setActiveProvider(id: string): void {
    if (!this.providers.has(id)) {
      throw new Error(`Provider "${id}" is not configured`);
    }
    this.activeProviderId = id;
    logger.info(`Switched active LLM provider to: ${id}`);
  }

  registerProvider(id: string, provider: LLMProvider): void {
    this.providers.set(id, provider);
  }

  withFallback(primaryId: string, fallbackId: string): LLMProvider {
    const primary = this.providers.get(primaryId);
    const fallback = this.providers.get(fallbackId);
    if (!primary || !fallback) throw new Error('Primary or fallback provider not found');
    return new FallbackProvider(primary, fallback);
  }
}

class FallbackProvider implements LLMProvider {
  get id() { return this.primary.id; }
  get displayName() { return `${this.primary.displayName} (with fallback)`; }
  get tier() { return this.primary.tier; }
  get supportsStreaming() { return this.primary.supportsStreaming; }
  get supportsJSON() { return this.primary.supportsJSON; }

  constructor(private primary: LLMProvider, private fallback: LLMProvider) {}

  async testConnection() {
    const result = await this.primary.testConnection();
    if (!result.connected) return this.fallback.testConnection();
    return result;
  }

  async listModels() { return this.primary.listModels(); }

  async generate(prompt: Parameters<LLMProvider['generate']>[0]) {
    try {
      return await this.primary.generate(prompt);
    } catch (err) {
      logger.warn('Primary LLM failed, using fallback', { error: (err as Error).message });
      return this.fallback.generate(prompt);
    }
  }

  async stream(...args: Parameters<LLMProvider['stream']>) {
    try {
      return await this.primary.stream(...args);
    } catch (err) {
      logger.warn('Primary LLM stream failed, using fallback', { error: (err as Error).message });
      return this.fallback.stream(...args);
    }
  }

  getUsage() { return this.primary.getUsage(); }
  estimateCost(tokens: number) { return this.primary.estimateCost(tokens); }
}

export const LLMFactory = new LLMFactoryClass();
