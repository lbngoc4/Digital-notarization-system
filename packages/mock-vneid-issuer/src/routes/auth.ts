import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { findCitizenById } from '../data/mock-citizens';
import { DIDService } from '../services/did.service';

const router = Router();
const JWT_SECRET = 'bneid-secret-2024';

router.post('/login', (req, res) => {
  const { citizenId, otp } = req.body;
  if (!citizenId || !otp) {
    return res.status(400).json({ error: 'Thieu citizenId hoac otp' });
  }

  const citizen = findCitizenById(citizenId);
  if (!citizen) {
    return res.status(401).json({ error: 'Khong tim thay cong dan' });
  }

  if (otp !== '123456') { // Mock simple validation
    return res.status(401).json({ error: 'Ma OTP khong hop le' });
  }

  const citizenDid = DIDService.citizenIdToDid(citizenId);
  
  const accessToken = jwt.sign(
    { sub: citizenId, did: citizenDid },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  return res.json({
    success: true,
    accessToken,
    citizenDid,
    citizenId,
    expiresIn: 3600,
    citizenInfo: {
      fullName: citizen.fullName,
      birthYear: citizen.birthYear
    }
  });
});

export default router;
