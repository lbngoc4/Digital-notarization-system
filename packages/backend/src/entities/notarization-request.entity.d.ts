export declare enum WorkflowState {
    INITIATED = "INITIATED",
    VIDEO_VERIFIED = "VIDEO_VERIFIED",
    SIGNED_CA = "SIGNED_CA",
    NOTARIZED_MINTED = "NOTARIZED_MINTED",
    REVOKED = "REVOKED"
}
export declare class NotarizationRequestEntity {
    id: string;
    onChainId: string;
    citizenDid: string;
    citizenAddress: string;
    docHash: string;
    docName: string;
    documentType: string;
    ipfsCid: string;
    state: WorkflowState;
    videoSessionHash: string;
    videoRoomId: string;
    notaryAddress: string;
    notaryDid: string;
    caSignature: string;
    sbtTokenId: string;
    zkpProofJson: string;
    publicSignals: string;
    citizenIdCommitmentHash: string;
    createdAt: Date;
    updatedAt: Date;
}
//# sourceMappingURL=notarization-request.entity.d.ts.map