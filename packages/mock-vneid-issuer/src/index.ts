import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { DIDService, IssuerKeyPair } from './services/did.service';
import { VCIssuerService } from './services/vc-issuer.service';
import authRoutes from './routes/auth';
import credentialsRoutes from './routes/credentials';
import { MOCK_CITIZENS } from './data/mock-citizens';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors({ origin: '*' }));
app.use(morgan('dev'));
app.use(express.json());

export let issuerKeyPair: IssuerKeyPair;
export let vcIssuerService: VCIssuerService;

async function bootstrap() {
  issuerKeyPair = await DIDService.generateIssuerKeypair();
  vcIssuerService = new VCIssuerService(issuerKeyPair, issuerKeyPair.did);

  console.log('='.repeat(50));
  console.log('Mock BNeID Issuer Service Starting...');
  console.log(`Issuer DID: ${issuerKeyPair.did}`);
  console.log(`Issuer Public Key: ${Buffer.from(issuerKeyPair.publicKey).toString('hex')}`);
  console.log('='.repeat(50));
  console.log('MOCK CITIZENS FOR DEMO (OTP is always "123456"):');
  MOCK_CITIZENS.forEach(c => {
    console.log(`- ${c.fullName} (${c.citizenId})`);
  });
  console.log('='.repeat(50));

  app.get('/', (req, res) => {
    res.json({
      service: 'Mock BNeID Issuer & Identity Provider',
      status: 'active',
      version: '1.0.0',
      did: issuerKeyPair?.did,
      endpoints: {
        health: '/health',
        auth: '/api/bneid/auth',
        credentials: '/api/bneid/credentials'
      }
    });
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'Mock BNeID Issuer', did: issuerKeyPair.did });
  });

  // BNeID primary endpoints
  app.use('/api/bneid/auth', authRoutes);
  app.use('/api/bneid/credentials', credentialsRoutes);
  
  // Legacy aliases
  app.use('/api/vneid/auth', authRoutes);
  app.use('/api/vneid/credentials', credentialsRoutes);

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  });

  app.listen(PORT, () => {
    console.log(`🚀 Mock BNeID service running on http://localhost:${PORT}`);
  });
}

bootstrap().catch(console.error);
