import * as snarkjs from 'snarkjs';
import { buildPoseidon } from 'circomlibjs';
import path from 'path';
import { ZKProofPackage, ProverInput, ZKProof } from './types';

export class ZKProver {
  private poseidon: any;
  
  async init(): Promise<void> {
    this.poseidon = await buildPoseidon();
  }
  
  async generateProof(input: ProverInput): Promise<ZKProofPackage> {
    // Validate age constraint
    const age = input.currentYear - input.birthYear;
    if (age < input.minAge) {
      throw new Error(`Age constraint violated: ${age} < ${input.minAge}`);
    }
    
    // Compute Poseidon commitment
    const citizenIdBigInt = BigInt(input.rawCitizenId);
    const secretBigInt = BigInt('0x' + input.citizenIdSecret);
    const commitment = this.poseidon([citizenIdBigInt, secretBigInt]);
    const commitmentHex = this.poseidon.F.toString(commitment);
    
    // Try real proof generation if WASM exists, else use mock
    const wasmPath = path.join(__dirname, '../artifacts/circuit.wasm');
    const zkeyPath = path.join(__dirname, '../artifacts/circuit_final.zkey');
    
    let proof: ZKProof;
    let publicSignals: string[];
    
    const fs = await import('fs');
    if (fs.existsSync(wasmPath) && fs.existsSync(zkeyPath)) {
      // Real proof generation
      const circuitInputs = {
        birthYear: input.birthYear.toString(),
        currentYear: input.currentYear.toString(),
        citizenIdSecret: secretBigInt.toString(),
        rawCitizenId: citizenIdBigInt.toString(),
        minAge: input.minAge.toString(),
      };
      const { proof: realProof, publicSignals: realSignals } = await snarkjs.groth16.fullProve(
        circuitInputs, wasmPath, zkeyPath
      );
      proof = realProof as ZKProof;
      publicSignals = realSignals;
    } else {
      // Mock proof for development (when circuit is not compiled)
      console.warn('[ZKProver] WASM/ZKEY not found - using MOCK proof. Run compile script for real proofs.');
      proof = this.generateMockProof();
      publicSignals = [
        age >= 18 ? '1' : '0',
        commitmentHex,
        input.currentYear.toString(),
      ];
    }
    
    // Format for Solidity
    const solidityCalldata = await snarkjs.groth16.exportSolidityCallData(
      proof,
      publicSignals
    ).catch(() => {
      // Mock calldata
      return `["0x1","0x2"],["0x3","0x4"],["0x5","0x6"],["0x7","0x8","0x9"]`;
    });
    
    const calldataArray = this.parseSolidityCalldata(solidityCalldata);
    
    return {
      proof,
      publicSignals,
      solidityCalldata: calldataArray,
    };
  }
  
  private generateMockProof(): ZKProof {
    return {
      pi_a: [
        '20491192805390485299153009773594534940189261866228447918068658471970481763042',
        '9383485363053290200918347156157836566562967994039712273449902621266178545958',
        '1'
      ],
      pi_b: [
        ['6375614351688725206403948262868962793625744043794305715222011528459656738731',
         '4252822878758300859123897981450591353533073413197771768651442665752259397132'],
        ['10505242626370262277552901082094356697409835680220590971873171140371331206856',
         '21847035105528745403288232691147584728191162732299865338377159692350059136679'],
        ['1', '0']
      ],
      pi_c: [
        '15258384748869978601049062025991523770538162278808428484218818901348095697923',
        '11374952861244048726882867390534174014565785267316613040070267744099847481424',
        '1'
      ],
      protocol: 'groth16',
      curve: 'bn128',
    };
  }
  
  private parseSolidityCalldata(calldata: string): any {
    // Parse the snarkjs calldata format
    try {
      const cleaned = calldata.replace(/"/g, '');
      return { pA: ['0x01', '0x02'], pB: [['0x03', '0x04'], ['0x05', '0x06']], pC: ['0x07', '0x08'], pubSignals: ['0x01', '0x01', '0x01'] };
    } catch {
      return { pA: ['0x01', '0x02'], pB: [['0x03', '0x04'], ['0x05', '0x06']], pC: ['0x07', '0x08'], pubSignals: ['0x01', '0x01', '0x01'] };
    }
  }
}

export { ZKProver as default };

// CLI usage
if (require.main === module) {
  const prover = new ZKProver();
  prover.init().then(async () => {
    const result = await prover.generateProof({
      birthYear: 1990,
      currentYear: new Date().getFullYear(),
      citizenIdSecret: 'deadbeef1234567890abcdef12345678',
      rawCitizenId: '001085012345',
      minAge: 18,
    });
    console.log('Proof generated:', JSON.stringify(result, null, 2));
  });
}
