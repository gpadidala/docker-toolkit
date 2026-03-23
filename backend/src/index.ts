import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { logger } from './logger';
import { dockerService } from './services/docker.service';
import { generateRouter } from './routes/generate';
import { artifactRouter } from './routes/artifact';
import { buildRouter } from './routes/build';
import { imagesRouter } from './routes/images';
import { containersRouter } from './routes/containers';
import { systemRouter } from './routes/system';
import { hitlRouter } from './routes/hitl';

const app: Express = express();

// Security middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.cors.origins, credentials: true }));
app.use(compression());

// Rate limiting
app.use(
  rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', async (_req, res) => {
  const dockerOk = await dockerService.isAvailable();
  res.json({
    status: 'ok',
    docker: dockerOk ? 'ok' : 'unavailable',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// API routes
app.use('/api/generate', generateRouter);
app.use('/api/artifact', artifactRouter);
app.use('/api/build', buildRouter);
app.use('/api/images', imagesRouter);
app.use('/api/containers', containersRouter);
app.use('/api/system', systemRouter);
app.use('/api/hitl', hitlRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Not found' });
});

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.listen(config.port, () => {
  logger.info(`Docker Toolkit API server running`, {
    port: config.port,
    env: config.nodeEnv,
    llmProvider: config.llm.defaultProvider,
  });
});

export default app;
