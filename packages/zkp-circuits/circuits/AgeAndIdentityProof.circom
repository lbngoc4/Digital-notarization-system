pragma circom 2.1.6;

include "node_modules/circomlib/circuits/poseidon.circom";
include "node_modules/circomlib/circuits/comparators.circom";

template AgeCheck() {
    signal input birthYear;
    signal input currentYear;
    signal input minAge;

    signal output isAbove18;

    signal age;
    age <== currentYear - birthYear;

    component gte = GreaterEqThan(16);
    gte.in[0] <== age;
    gte.in[1] <== minAge;

    isAbove18 <== gte.out;
}

template IdentityCommitment() {
    signal input rawCitizenId;
    signal input citizenIdSecret;

    signal output commitment;

    component hasher = Poseidon(2);
    hasher.inputs[0] <== rawCitizenId;
    hasher.inputs[1] <== citizenIdSecret;

    commitment <== hasher.out;
}

template AgeAndIdentityProof() {
    signal input birthYear;
    signal input currentYear;
    signal input minAge;
    
    signal input citizenIdSecret;
    signal input rawCitizenId;

    signal input citizenIdCommitmentHash;
    
    signal output isAbove18;

    component ageCheck = AgeCheck();
    ageCheck.birthYear <== birthYear;
    ageCheck.currentYear <== currentYear;
    ageCheck.minAge <== minAge;
    isAbove18 <== ageCheck.isAbove18;

    component identity = IdentityCommitment();
    identity.rawCitizenId <== rawCitizenId;
    identity.citizenIdSecret <== citizenIdSecret;

    identity.commitment === citizenIdCommitmentHash;
}

component main {public [currentYear, minAge, citizenIdCommitmentHash]} = AgeAndIdentityProof();
