$ErrorActionPreference = "Stop"

$CIRCUIT_NAME = "AgeAndIdentityProof"
$CIRCUITS_DIR = ".\circuits"
$ARTIFACTS_DIR = ".\artifacts"
$CONTRACTS_DIR = ".\contracts"

New-Item -ItemType Directory -Force -Path $ARTIFACTS_DIR | Out-Null
New-Item -ItemType Directory -Force -Path $CONTRACTS_DIR | Out-Null

Write-Host "=== Checking dependencies ==="
if (!(Get-Command circom -ErrorAction SilentlyContinue)) {
    Write-Host "circom not found. Install: cargo install circom"
    exit 1
}

Write-Host "=== Step 1: Compile Circom circuit ==="
circom $CIRCUITS_DIR\$CIRCUIT_NAME.circom --r1cs --wasm --sym -o $ARTIFACTS_DIR

Write-Host "=== Step 2: Download Powers of Tau (phase 1) ==="
if (!(Test-Path "$ARTIFACTS_DIR\pot12_final.ptau")) {
    Invoke-WebRequest -Uri "https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_12.ptau" -OutFile "$ARTIFACTS_DIR\pot12_final.ptau"
}

Write-Host "=== Step 3: Setup phase 2 (circuit specific) ==="
snarkjs groth16 setup $ARTIFACTS_DIR\$CIRCUIT_NAME.r1cs $ARTIFACTS_DIR\pot12_final.ptau $ARTIFACTS_DIR\circuit_0000.zkey

Write-Host "=== Step 4: Contribute randomness ==="
Write-Output "notarization-e2e-contribution" | snarkjs zkey contribute $ARTIFACTS_DIR\circuit_0000.zkey $ARTIFACTS_DIR\circuit_final.zkey --name="Notarization Dev"

Write-Host "=== Step 5: Export verification key ==="
snarkjs zkey export verificationkey $ARTIFACTS_DIR\circuit_final.zkey $ARTIFACTS_DIR\verification_key.json

Write-Host "=== Step 6: Generate Solidity verifier ==="
snarkjs zkey export solidityverifier $ARTIFACTS_DIR\circuit_final.zkey $CONTRACTS_DIR\ZKPVerifier.sol

Write-Host "=== Copy WASM to artifacts ==="
Copy-Item "$ARTIFACTS_DIR\${CIRCUIT_NAME}_js\$CIRCUIT_NAME.wasm" -Destination "$ARTIFACTS_DIR\circuit.wasm" -Force

Write-Host "✓ ZKP compilation complete!"
Write-Host "Artifacts: $ARTIFACTS_DIR\"
Write-Host "Verifier: $CONTRACTS_DIR\ZKPVerifier.sol"
