import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { IoAdapter } from '@nestjs/platform-socket.io';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  
  // CORS
  app.enableCors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] });
  
  // WebSocket adapter
  app.useWebSocketAdapter(new IoAdapter(app));
  
  // Global validation pipe
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  
  // API prefix
  app.setGlobalPrefix('api');
  
  // Swagger
  const config = new DocumentBuilder()
    .setTitle('Notarization API')
    .setDescription('Decentralized Digital Notarization System API - Vietnam BNeID')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
  
  const port = process.env.PORT || 3000;
  await app.listen(port);
  
  logger.log(`🚀 Backend running on: http://localhost:${port}`);
  logger.log(`📖 Swagger API Docs: http://localhost:${port}/api/docs`);
  logger.log(`🔌 WebSocket Signaling: ws://localhost:${port}/signaling`);
}

bootstrap();
