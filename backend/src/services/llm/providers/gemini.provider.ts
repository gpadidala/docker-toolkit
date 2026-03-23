import { GoogleGenerativeAI } from '@google/generative-ai';
import type { LLMPrompt, LLMResponse, ModelInfo, ConnectionStatus } from '@docker-toolkit/types';
import { BaseProvider } from '../llm.provider';
import { config } from '../../../config';

export class GeminiProvider extends BaseProvider {
  readonly id = 'gemini' as const;
  readonly displayName: string;
  readonly tier = 'cloud' as const;
  readonly supportsStreaming = true;
  readonly supportsJSON = true;

  private client: GoogleGenerativeAI;
  private model: string;

  constructor(apiKey = config.llm.gemini.apiKey, model = config.llm.gemini.model) {
    super();
    this.model = model;
    this.displayName = `Google Gemini (${model})`;
    this.client = new GoogleGenerativeAI(apiKey);
  }

  async testConnection(): Promise<ConnectionStatus> {
    const start = Date.now();
    try {
      const genModel = this.client.getGenerativeModel({ model: this.model });
      await genModel.generateContent('ping');
      return { connected: true, latencyMs: Date.now() - start };
    } catch (err) {
      return { connected: false, error: (err as Error).message };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    return [
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', contextLength: 1000000 },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', contextLength: 1000000 },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', contextLength: 1000000 },
    ];
  }

  async generate(prompt: LLMPrompt): Promise<LLMResponse> {
    const start = Date.now();
    const genModel = this.client.getGenerativeModel({
      model: this.model,
      systemInstruction: prompt.system,
      generationConfig: {
        temperature: prompt.temperature ?? 0.2,
        maxOutputTokens: prompt.maxTokens ?? 4096,
        ...(prompt.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
      },
    });

    const result = await genModel.generateContent(prompt.user);
    const response = result.response;
    const content = response.text();
    const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
    this.trackUsage(inputTokens, outputTokens);

    return {
      content,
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
    try {
      const genModel = this.client.getGenerativeModel({
        model: this.model,
        systemInstruction: prompt.system,
        generationConfig: {
          temperature: prompt.temperature ?? 0.2,
          maxOutputTokens: prompt.maxTokens ?? 4096,
        },
      });

      const result = await genModel.generateContentStream(prompt.user);
      for await (const chunk of result.stream) {
        const text = chunk.text();
        if (text) onChunk(text);
      }
      onDone();
    } catch (err) {
      if (onError) onError(err as Error);
      else throw err;
    }
  }
}
