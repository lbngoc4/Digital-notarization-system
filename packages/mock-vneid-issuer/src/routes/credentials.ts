import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { vcIssuerService, issuerKeyPair, zkAttestationService } from '../index';
import { findCitizenById } from '../data/mock-citizens';
import { DIDService } from '../services/did.service';
import { JWT_SECRET } from '../config';

const router = Router();

const authMiddleware = (req: any, res: any, next: any) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Thieu token xac thuc' });
  }
  
  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET) as any;
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token khong hop le' });
  }
};

router.post('/issue', authMiddleware, async (req: any, res: any) => {
  const { holderDid } = req.body;
  const citizenId = req.user.sub;
  
  const citizen = findCitizenById(citizenId);
  if (!citizen) return res.status(404).json({ error: 'Khong tim thay cong dan' });

  const finalHolderDid = holderDid || DIDService.citizenIdToDid(citizenId);
  
  try {
    const credential = await vcIssuerService.issueIdentityCredential(citizen, finalHolderDid);
    // ZK attestation: lets the holder prove age/identity in zero knowledge (verified inside the circuit)
    const zkAttestation = zkAttestationService.attest(citizen.birthYear, citizen.citizenId, finalHolderDid);
    return res.json({ success: true, credential, holderDid: finalHolderDid, zkAttestation });
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});

router.post('/verify', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Thieu credential' });

  const result = await vcIssuerService.verifyCredential(credential);
  return res.json(result);
});

router.get('/issuer-info', (req, res) => {
  res.json({
    did: issuerKeyPair.did,
    publicKey: Buffer.from(issuerKeyPair.publicKey).toString('hex'),
    zkPublicKey: zkAttestationService.publicKey,
    metadata: {
      name: 'BNeID National Identity Authority',
      country: 'VN'
    }
  });
});

export default router;
