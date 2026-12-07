// Must stay first: loads .env before any module reads process.env (CORS origins, secrets, accounts file)
import 'dotenv/config';
import * as fs from 'fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { IoAdapter } from '@nestjs/platform-socket.io';
import helmet from 'helmet';
import { allowedOrigins, checkSecurity, isProduction } from './config/security';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Refuse to start with unsafe configuration in production; explain what is wrong
  const report = checkSecurity(process.env, (p) => fs.existsSync(p));
  report.warnings.forEach((w) => logger.warn(w));
  if (report.errors.length) {
    console.error('\nRefusing to start: unsafe configuration for NODE_ENV=production\n');
    report.errors.forEach((e) => console.error('  - ' + e));
    console.error('');
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);

  app.use(helmet());

  // CORS: only the configured frontend origin(s), never "*"
  app.enableCors({
    origin: allowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-commune-key'],
  });

  // WebSocket adapter
  app.useWebSocketAdapter(new IoAdapter(app));

  // Global validation pipe: DTOs only accept what they declare
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // API prefix
  app.setGlobalPrefix('api');

  // Swagger lists every endpoint: on by default for development, off in production unless asked for
  const swaggerOn = process.env.SWAGGER_ENABLED ? process.env.SWAGGER_ENABLED === 'true' : !isProduction();
  if (swaggerOn) {
    const config = new DocumentBuilder()
      .setTitle('Notarization API')
      .setDescription('Decentralized Digital Notarization System API - Vietnam BNeID')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`🚀 Backend running on: http://localhost:${port}`);
  if (swaggerOn) logger.log(`📖 Swagger API Docs: http://localhost:${port}/api/docs`);
  logger.log(`🔌 WebSocket Signaling: ws://localhost:${port}/signaling`);
  logger.log(`🔒 CORS origins: ${allowedOrigins().join(', ')}`);
}

bootstrap();
