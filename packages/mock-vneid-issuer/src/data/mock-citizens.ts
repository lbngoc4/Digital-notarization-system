import { MockCitizen } from '../types';

export const MOCK_CITIZENS: MockCitizen[] = [
  { id: '1', citizenId: '001085012345', fullName: 'Nguyen Van An', birthYear: 1985, birthDate: '1985-03-15', address: '123 Nguyen Hue, Q1, TP.HCM', phone: '0901234567', biometricOtpSeed: 'SEED001', isActive: true },
  { id: '2', citizenId: '079090023456', fullName: 'Tran Thi Binh', birthYear: 1990, birthDate: '1990-07-22', address: '456 Le Loi, Q3, TP.HCM', phone: '0912345678', biometricOtpSeed: 'SEED002', isActive: true },
  { id: '3', citizenId: '031080034567', fullName: 'Le Duc Cuong', birthYear: 1980, birthDate: '1980-11-30', address: '789 Hoang Dieu, Q4, TP.HCM', phone: '0923456789', biometricOtpSeed: 'SEED003', isActive: true },
  { id: '4', citizenId: '001096045678', fullName: 'Pham Thi Dung', birthYear: 1996, birthDate: '1996-01-10', address: '321 Tran Hung Dao, Q5, TP.HCM', phone: '0934567890', biometricOtpSeed: 'SEED004', isActive: true },
  { id: '5', citizenId: '025088056789', fullName: 'Hoang Minh Em', birthYear: 1988, birthDate: '1988-09-05', address: '654 Dien Bien Phu, Q10, TP.HCM', phone: '0945678901', biometricOtpSeed: 'SEED005', isActive: true },
  // Under 18: can log in and receive credentials, but cannot produce an age proof
  { id: '6', citizenId: '001012067890', fullName: 'Vu Gia Bao', birthYear: 2012, birthDate: '2012-04-18', address: '12 Pasteur, Q1, TP.HCM', phone: '0956789012', biometricOtpSeed: 'SEED006', isActive: true }
];

export function findCitizenById(citizenId: string): MockCitizen | undefined {
  return MOCK_CITIZENS.find(c => c.citizenId === citizenId);
}
