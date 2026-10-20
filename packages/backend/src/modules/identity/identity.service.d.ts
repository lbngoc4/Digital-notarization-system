import { ConfigService } from '@nestjs/config';
export declare class IdentityService {
    private configService;
    private readonly logger;
    constructor(configService: ConfigService);
    verifyVC(credential: any): Promise<{
        valid: boolean;
        errors: string[];
    }>;
    generateZKPProof(citizenId: string, birthYear: number): Promise<any>;
    fetchCitizenVC(accessToken: string): Promise<any>;
}
//# sourceMappingURL=identity.service.d.ts.map