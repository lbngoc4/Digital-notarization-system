import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { findCitizenById } from '../data/mock-citizens';
import { DIDService } from '../services/did.service';
import { DEMO_OTP, JWT_SECRET, clearLoginFailures, loginBlocked, recordLoginFailure } from '../config';
import { timingSafeEqual } from 'crypto';

const router = Router();

const sameOtp = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

router.post('/login', (req, res) => {
  const { citizenId, otp } = req.body;
  if (!citizenId || !otp) {
    return res.status(400).json({ error: 'Thieu citizenId hoac otp' });
  }

  const limiterKey = `${req.ip}|${String(citizenId)}`;
  if (loginBlocked(limiterKey)) {
    return res.status(429).json({ error: 'Qua nhieu lan thu. Vui long thu lai sau.' });
  }

  const citizen = findCitizenById(String(citizenId));
  if (!citizen) {
    recordLoginFailure(limiterKey);
    return res.status(401).json({ error: 'Khong tim thay cong dan' });
  }

  if (!sameOtp(String(otp), DEMO_OTP)) { // Mock validation: one demo OTP for everyone
    recordLoginFailure(limiterKey);
    return res.status(401).json({ error: 'Ma OTP khong hop le' });
  }
  clearLoginFailures(limiterKey);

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
