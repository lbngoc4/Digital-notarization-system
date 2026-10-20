#!/bin/bash
set -e

CIRCUIT_NAME="AgeAndIdentityProof"
CIRCUITS_DIR="./circuits"
ARTIFACTS_DIR="./artifacts"
CONTRACTS_DIR="./contracts"

mkdir -p $ARTIFACTS_DIR $CONTRACTS_DIR

echo "=== Checking dependencies ==="
if ! command -v circom &> /dev/null; then
    echo "circom not found. Install: cargo install circom"
    echo "Or: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh && cargo install --git https://github.com/iden3/circom.git"
    exit 1
fi

echo "=== Step 1: Compile Circom circuit ==="
circom $CIRCUITS_DIR/$CIRCUIT_NAME.circom --r1cs --wasm --sym -o $ARTIFACTS_DIR

echo "=== Step 2: Download Powers of Tau (phase 1) ==="
if [ ! -f "$ARTIFACTS_DIR/pot12_final.ptau" ]; then
    curl -L https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_12.ptau -o $ARTIFACTS_DIR/pot12_final.ptau
fi

echo "=== Step 3: Setup phase 2 (circuit specific) ==="
snarkjs groth16 setup $ARTIFACTS_DIR/$CIRCUIT_NAME.r1cs $ARTIFACTS_DIR/pot12_final.ptau $ARTIFACTS_DIR/circuit_0000.zkey

echo "=== Step 4: Contribute randomness ==="
echo "notarization-e2e-contribution" | snarkjs zkey contribute $ARTIFACTS_DIR/circuit_0000.zkey $ARTIFACTS_DIR/circuit_final.zkey --name="Notarization Dev"

echo "=== Step 5: Export verification key ==="
snarkjs zkey export verificationkey $ARTIFACTS_DIR/circuit_final.zkey $ARTIFACTS_DIR/verification_key.json

echo "=== Step 6: Generate Solidity verifier ==="
snarkjs zkey export solidityverifier $ARTIFACTS_DIR/circuit_final.zkey $CONTRACTS_DIR/ZKPVerifier.sol

echo "=== Copy WASM to artifacts ==="
cp $ARTIFACTS_DIR/${CIRCUIT_NAME}_js/$CIRCUIT_NAME.wasm $ARTIFACTS_DIR/circuit.wasm

echo "✓ ZKP compilation complete!"
echo "Artifacts: $ARTIFACTS_DIR/"
echo "Verifier: $CONTRACTS_DIR/ZKPVerifier.sol"
