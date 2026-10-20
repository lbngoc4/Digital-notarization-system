import { IdentityService } from './identity.service';
import { VerifyVCDto, GenerateProofDto } from './dto/verify-vc.dto';
export declare class IdentityController {
    private readonly identityService;
    constructor(identityService: IdentityService);
    verifyVC(verifyVCDto: VerifyVCDto): Promise<{
        valid: boolean;
        errors: string[];
    }>;
    generateProof(generateProofDto: GenerateProofDto): Promise<any>;
    fetchVC(accessToken: string): Promise<any>;
}
//# sourceMappingURL=identity.controller.d.ts.map