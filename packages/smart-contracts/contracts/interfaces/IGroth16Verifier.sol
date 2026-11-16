// SPDX-License-Identifier: MIT
pragma solidity ^0.8.4;

/// @notice Interface of the snarkjs-generated verifier for the AgeAndIdentityProof circuit.
/// @dev Public signals, in order:
///      [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash]
interface IGroth16Verifier {
    function verifyProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[7] calldata _pubSignals
    ) external view returns (bool);
}
