export interface MockCitizen {
  id: string;
  citizenId: string;
  fullName: string;
  birthYear: number;
  birthDate: string;
  address: string;
  phone: string;
  biometricOtpSeed: string;
  isActive: boolean;
}

export interface IssuedCredential {
  '@context': string[];
  id: string;
  type: string[];
  issuer: {
    id: string;
    name: string;
    country: string;
  };
  issuanceDate: string;
  expirationDate: string;
  credentialSubject: {
    id: string;
    citizenIdHash: string;
    fullName: string;
    birthYear: number;
    isAbove18: boolean;
    address: string;
    nationality: string;
    residenceProvince?: string;
    credentialStatus: {
      id: string;
      type: string;
    };
  };
  proof: {
    type: string;
    created: string;
    verificationMethod: string;
    proofPurpose: string;
    proofValue: string;
  };
}

export interface LoginRequest {
  citizenId: string;
  otp: string;
}

export interface LoginResponse {
  success: boolean;
  accessToken: string;
  citizenDid: string;
  citizenId: string;
  expiresIn: number;
  citizenInfo?: {
    fullName: string;
    birthYear: number;
  };
}

export interface IssueCredentialRequest {
  citizenDid?: string;
}

export interface IssueCredentialResponse {
  success: boolean;
  credential: IssuedCredential;
  holderDid: string;
}
