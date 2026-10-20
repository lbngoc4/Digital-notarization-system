declare const _default: () => {
    port: number;
    frontendUrl: string;
    mockVneidUrl: string;
    hardhatRpcUrl: string;
    privateKey: string;
    contracts: {
        workflowAddress: string;
        sbtAddress: string;
        verifierAddress: string;
    };
    jwtSecret: string;
    ipfsEnabled: boolean;
    database: {
        type: "sqlite";
        database: string;
    };
};
export default _default;
//# sourceMappingURL=configuration.d.ts.map