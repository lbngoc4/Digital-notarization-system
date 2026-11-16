pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/eddsaposeidon.circom";

/*
 * AgeAndIdentityProof
 *
 * Proves, without revealing the birth year or the citizen ID:
 *   1. the BNeID issuer (identified by its BabyJubJub public key) attested
 *      (birthYear, citizenId, didHash) -> EdDSA-Poseidon signature over Poseidon(birthYear, citizenId, didHash)
 *   2. the holder is at least `minAge` years old in `currentYear`
 *   3. `commitment` = Poseidon(citizenId, secret) is bound to that same attested citizenId
 *   4. the proof is bound to one wallet address (`holderAddress`) so it cannot be replayed by someone else
 *   5. the attestation was issued to a specific holder DID (`didHash`), which the verifier compares with the
 *      subject of the credential it was shown, so a proof cannot be paired with another person's credential
 *
 * Public signals, in this exact order (the order the Solidity verifier expects):
 *   [0] issuerAx   [1] issuerAy   [2] currentYear   [3] minAge   [4] commitment   [5] holderAddress   [6] didHash
 */
template AgeAndIdentityProof() {
    // ---- public inputs
    signal input issuerAx;
    signal input issuerAy;
    signal input currentYear;
    signal input minAge;
    signal input commitment;
    signal input holderAddress;
    signal input didHash;          // sha256(holder DID) >> 8, a 248-bit field element

    // ---- private inputs
    signal input birthYear;
    signal input citizenId;
    signal input secret;
    signal input sigS;
    signal input sigR8x;
    signal input sigR8y;

    // Range checks: stop field wrap-around from faking an age.
    component yearBits = Num2Bits(12);   // birthYear < 4096
    yearBits.in <== birthYear;
    component currentBits = Num2Bits(12); // currentYear < 4096
    currentBits.in <== currentYear;
    component minAgeBits = Num2Bits(8);  // minAge < 256
    minAgeBits.in <== minAge;
    component addrBits = Num2Bits(160);  // an Ethereum address
    addrBits.in <== holderAddress;

    component didBits = Num2Bits(248);
    didBits.in <== didHash;

    // 1. Issuer attestation over (birthYear, citizenId, didHash)
    component attestation = Poseidon(3);
    attestation.inputs[0] <== birthYear;
    attestation.inputs[1] <== citizenId;
    attestation.inputs[2] <== didHash;

    component sigCheck = EdDSAPoseidonVerifier();
    sigCheck.enabled <== 1;
    sigCheck.Ax <== issuerAx;
    sigCheck.Ay <== issuerAy;
    sigCheck.S <== sigS;
    sigCheck.R8x <== sigR8x;
    sigCheck.R8y <== sigR8y;
    sigCheck.M <== attestation.out;

    // 2. birthYear + minAge <= currentYear  (no subtraction, so no negative wrap)
    component ageOk = LessEqThan(13);
    ageOk.in[0] <== birthYear + minAge;
    ageOk.in[1] <== currentYear;
    ageOk.out === 1;

    // 3. Identity commitment bound to the attested citizenId
    component id = Poseidon(2);
    id.inputs[0] <== citizenId;
    id.inputs[1] <== secret;
    id.out === commitment;

    // 4. Make holderAddress part of the constraint system (otherwise it would be unconstrained)
    signal addressSquare;
    addressSquare <== holderAddress * holderAddress;
}

component main {public [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash]} = AgeAndIdentityProof();
