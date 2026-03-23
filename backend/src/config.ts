import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '8080', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  llm: {
    defaultProvider: (process.env.DEFAULT_LLM_PROVIDER || 'ollama') as string,
    ollama: {
      baseUrl: process.env.OLLAMA_BASE_URL || 'http://ollama:11434',
      model: process.env.OLLAMA_MODEL || 'codellama:13b-instruct',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      model: process.env.OPENAI_MODEL || 'gpt-4o',
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY || '',
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',
    },
    gemini: {
      apiKey: process.env.GEMINI_API_KEY || '',
      model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    },
    bedrock: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      region: process.env.AWS_REGION || 'us-east-1',
      model: process.env.BEDROCK_MODEL || 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    },
    azureOpenai: {
      endpoint: process.env.AZURE_OPENAI_ENDPOINT || '',
      apiKey: process.env.AZURE_OPENAI_API_KEY || '',
      deployment: process.env.AZURE_OPENAI_DEPLOYMENT || '',
      apiVersion: process.env.AZURE_OPENAI_API_VERSION || '2024-02-01',
    },
    groq: {
      apiKey: process.env.GROQ_API_KEY || '',
      model: process.env.GROQ_MODEL || 'llama-3.1-70b-versatile',
    },
    mistral: {
      apiKey: process.env.MISTRAL_API_KEY || '',
      model: process.env.MISTRAL_MODEL || 'codestral-latest',
    },
    huggingface: {
      apiKey: process.env.HUGGINGFACE_API_KEY || '',
      model: process.env.HUGGINGFACE_MODEL || 'Qwen/Qwen2.5-Coder-32B-Instruct',
    },
    custom: {
      baseUrl: process.env.CUSTOM_LLM_BASE_URL || '',
      apiKey: process.env.CUSTOM_LLM_API_KEY || '',
      model: process.env.CUSTOM_LLM_MODEL || '',
      displayName: process.env.CUSTOM_LLM_DISPLAY_NAME || 'Custom Endpoint',
    },
  },

  docker: {
    socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
    buildCacheDir: process.env.BUILD_CACHE_DIR || '/tmp/docker-toolkit-cache',
  },

  security: {
    jwtSecret: process.env.JWT_SECRET || 'change-me-in-production',
    encryptionKey: process.env.ENCRYPTION_KEY || 'change-me-32-chars-minimum-here!',
    approvalTokenTtlMs: 15 * 60 * 1000, // 15 minutes
  },

  upload: {
    maxFileSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '500', 10),
    uploadDir: process.env.UPLOAD_DIR || '/tmp/docker-toolkit-uploads',
  },

  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173').split(','),
  },
};
