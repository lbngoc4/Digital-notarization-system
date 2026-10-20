// SPDX-License-Identifier: GPL-3.0
// Groth16 verifier for AgeAndIdentityProof circuit
// Written to be compatible with Solidity 0.8.24 + evmVersion=cancun (no viaIR)
pragma solidity ^0.8.4;

contract Groth16Verifier {
    uint256 constant r = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    uint256 constant q = 21888242871839275222246405745257275088696311157297823662689037894645226208583;

    // VK values from verification_key.json
    uint256 constant alphax  = 20491192805390485299153009773594534940189261866228447918068658471970481763042;
    uint256 constant alphay  = 9383485363053290200918347156157836566562967994039712273449902621266178545958;
    uint256 constant betax1  = 6375614351688725206403948262868962793625744043794305715222011528459656738731;
    uint256 constant betax2  = 4252822878758300859123897981450591353533073413197771768651442665752259397132;
    uint256 constant betay1  = 10505242626370262277552901082094356697409835680220590971873171140371331206856;
    uint256 constant betay2  = 21847035105528745403288232691147584728191162732299865338377159692350059136679;
    uint256 constant gammax1 = 10857046999023057135944570762232829481370756359578518086990519993285655852781;
    uint256 constant gammax2 = 11559732032986387107991004021392285783925812861821192530917403151452391805634;
    uint256 constant gammay1 = 8495653923123431417604973247489272438418190587263600148770280649306958101930;
    uint256 constant gammay2 = 4082367875863433681332203403145435568316851327593401208105741076214120093531;
    uint256 constant deltax1 = 15258384748869978601049062025991523770538162278808428484218818901348095697923;
    uint256 constant deltax2 = 11374952861244048726882867390534174014565785267316613040070267744099847481424;
    uint256 constant deltay1 = 14383023888026810467900977988093379757963065379398543379338040921282095028395;
    uint256 constant deltay2 = 17194884823628879019773466461456494012534541025248831614007705437186990777467;

    uint256 constant IC0x = 5981535641528891869278049613019684099999090462019765849027831659735609671264;
    uint256 constant IC0y = 13413028695082219834218942067877521862609428041034890397680786128853956248720;
    uint256 constant IC1x = 12537022832063616568024892476393285765977540038706254516267720869985050325879;
    uint256 constant IC1y = 4735774882624745649697803064847965696636949620218218424131726684282673047944;
    uint256 constant IC2x = 18498785540547789095543421481378756413720283183395827543551148989781316613897;
    uint256 constant IC2y = 3009866748380580779726018847783028985694093018897987174266688505064316044498;
    uint256 constant IC3x = 11432049244568041685879440434700400399785040218219143568018564855985791456490;
    uint256 constant IC3y = 17048427090892555553745499702898487867975960818685975534093501688028148682516;

    /// @notice Verify a Groth16 proof for 3 public signals
    function verifyProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[3] calldata _pubSignals
    ) public view returns (bool) {
        // Field checks
        require(_pubSignals[0] < q, "ZKP: signal[0] overflow");
        require(_pubSignals[1] < q, "ZKP: signal[1] overflow");
        require(_pubSignals[2] < q, "ZKP: signal[2] overflow");

        // Step 1: Compute vk_x = IC0 + s0*IC1 + s1*IC2 + s2*IC3
        uint256[2] memory vk_x;
        vk_x[0] = IC0x;
        vk_x[1] = IC0y;
        vk_x = _ecAdd(vk_x, _ecMul([IC1x, IC1y], _pubSignals[0]));
        vk_x = _ecAdd(vk_x, _ecMul([IC2x, IC2y], _pubSignals[1]));
        vk_x = _ecAdd(vk_x, _ecMul([IC3x, IC3y], _pubSignals[2]));

        // Step 2: Pairing check
        // e(-pA, pB) * e(alpha, beta) * e(vk_x, gamma) * e(pC, delta) == 1
        uint256[24] memory input;
        // Pair 1: (-pA, pB)
        input[0]  = _pA[0];
        input[1]  = q - (_pA[1] % q); // negate pA.y
        input[2]  = _pB[0][1];
        input[3]  = _pB[0][0];
        input[4]  = _pB[1][1];
        input[5]  = _pB[1][0];
        // Pair 2: (alpha, beta)
        input[6]  = alphax;
        input[7]  = alphay;
        input[8]  = betax1;
        input[9]  = betax2;
        input[10] = betay1;
        input[11] = betay2;
        // Pair 3: (vk_x, gamma)
        input[12] = vk_x[0];
        input[13] = vk_x[1];
        input[14] = gammax1;
        input[15] = gammax2;
        input[16] = gammay1;
        input[17] = gammay2;
        // Pair 4: (pC, delta)
        input[18] = _pC[0];
        input[19] = _pC[1];
        input[20] = deltax1;
        input[21] = deltax2;
        input[22] = deltay1;
        input[23] = deltay2;

        uint256[1] memory out;
        bool success;
        assembly {
            success := staticcall(sub(gas(), 2000), 8, input, 768, out, 32)
        }
        return success && out[0] == 1;
    }

    /// @dev BN128 elliptic curve point addition (precompile 0x06)
    function _ecAdd(uint256[2] memory p1, uint256[2] memory p2) internal view returns (uint256[2] memory r2) {
        uint256[4] memory input;
        input[0] = p1[0];
        input[1] = p1[1];
        input[2] = p2[0];
        input[3] = p2[1];
        bool success;
        assembly {
            success := staticcall(sub(gas(), 2000), 6, input, 128, r2, 64)
        }
        require(success, "ZKP: ecAdd failed");
    }

    /// @dev BN128 elliptic curve scalar multiplication (precompile 0x07)
    function _ecMul(uint256[2] memory p, uint256 s) internal view returns (uint256[2] memory r2) {
        uint256[3] memory input;
        input[0] = p[0];
        input[1] = p[1];
        input[2] = s;
        bool success;
        assembly {
            success := staticcall(sub(gas(), 2000), 7, input, 96, r2, 64)
        }
        require(success, "ZKP: ecMul failed");
    }

    /// @notice Verify a ZKP proof for age + identity
    /// @param _pA Proof point A
    /// @param _pB Proof point B
    /// @param _pC Proof point C
    /// @param _pubSignals [isAbove18, citizenIdCommitmentHash, currentYear]
    function verifyAgeAndIdentityProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[3] calldata _pubSignals
    ) external view returns (bool) {
        require(_pubSignals[0] == 1, "ZKPVerifier: isAbove18 must be 1");
        require(_pubSignals[2] <= block.timestamp / 365 days + 1970, "ZKPVerifier: year out of range");
        return verifyProof(_pA, _pB, _pC, _pubSignals);
    }

    /// @notice Mock verification for development (when real proofs are not available)
    /// @dev REMOVE THIS IN PRODUCTION
    function mockVerifyProof(uint[3] calldata _pubSignals) external pure returns (bool) {
        return _pubSignals[0] == 1; // isAbove18 must be 1
    }
}
