// SPDX-License-Identifier: GPL-3.0
pragma solidity ^0.8.4;

contract Groth16Verifier {
    // Scalar field size
    uint256 constant r = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    // Base field size
    uint256 constant q = 21888242871839275222246405745257275088696311157297823662689037894645226208583;

    // Verification Key data (from verification_key.json)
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

    // Memory data
    uint16 constant pVk = 0;
    uint16 constant pPairing = 128;
    uint16 constant pLastMem = 896;

    function verifyProof(uint[2] calldata _pA, uint[2][2] calldata _pB, uint[2] calldata _pC, uint[3] calldata _pubSignals) public view returns (bool) {
        assembly {
            function checkField(v) {
                if iszero(lt(v, q)) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }

            // G1 function to multiply a G1 value(x,y) to value in an address
            function g1_mulAccC(pR, x, y, s) {
                let success
                let mIn := mload(0x40)
                mstore(mIn, x)
                mstore(add(mIn, 32), y)
                mstore(add(mIn, 64), s)

                success := staticcall(sub(gas(), 2000), 7, mIn, 96, mIn, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }

                mstore(add(mIn, 64), mload(pR))
                mstore(add(mIn, 96), mload(add(pR, 32)))

                success := staticcall(sub(gas(), 2000), 6, mIn, 128, pR, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }

            function checkPairing(pA, pB, pC, pubSignals, pMem) -> isOk {
                let _pPairing := add(pMem, pPairing)
                let _pVk := add(pMem, pVk)

                mstore(_pVk, IC0x)
                mstore(add(_pVk, 32), IC0y)

                // Compute the linear combination vk_x
                g1_mulAccC(_pVk, IC1x, IC1y, calldataload(add(pubSignals, 0)))
                g1_mulAccC(_pVk, IC2x, IC2y, calldataload(add(pubSignals, 32)))
                g1_mulAccC(_pVk, IC3x, IC3y, calldataload(add(pubSignals, 64)))

                // -A
                mstore(_pPairing, calldataload(pA))
                mstore(add(_pPairing, 32), mod(sub(q, calldataload(add(pA, 32))), q))

                // B
                mstore(add(_pPairing, 64), calldataload(add(pB, 64)))
                mstore(add(_pPairing, 96), calldataload(add(pB, 96)))
                mstore(add(_pPairing, 128), calldataload(pB))
                mstore(add(_pPairing, 160), calldataload(add(pB, 32)))

                // alpha1
                mstore(add(_pPairing, 192), alphax)
                mstore(add(_pPairing, 224), alphay)

                // beta2
                mstore(add(_pPairing, 256), betax1)
                mstore(add(_pPairing, 288), betax2)
                mstore(add(_pPairing, 320), betay1)
                mstore(add(_pPairing, 352), betay2)

                // vk_x
                mstore(add(_pPairing, 384), mload(add(pMem, pVk)))
                mstore(add(_pPairing, 416), mload(add(add(pMem, pVk), 32)))

                // gamma2
                mstore(add(_pPairing, 448), gammax1)
                mstore(add(_pPairing, 480), gammax2)
                mstore(add(_pPairing, 512), gammay1)
                mstore(add(_pPairing, 544), gammay2)

                // C
                mstore(add(_pPairing, 576), calldataload(pC))
                mstore(add(_pPairing, 608), calldataload(add(pC, 32)))

                // delta2
                mstore(add(_pPairing, 640), deltax1)
                mstore(add(_pPairing, 672), deltax2)
                mstore(add(_pPairing, 704), deltay1)
                mstore(add(_pPairing, 736), deltay2)

                let success := staticcall(sub(gas(), 2000), 8, _pPairing, 768, _pPairing, 0x20)

                isOk := and(success, mload(_pPairing))
            }

            let pMem := mload(0x40)
            mstore(0x40, add(pMem, pLastMem))

            // Validate that all fields are less than the prime q
            checkField(calldataload(add(_pubSignals, 0)))
            checkField(calldataload(add(_pubSignals, 32)))
            checkField(calldataload(add(_pubSignals, 64)))

            // Validate all evaluations
            let isValid := checkPairing(add(_pA.offset, 0), _pB.offset, _pC.offset, _pubSignals.offset, pMem)
            mstore(0, isValid)
            return(0, 0x20)
        }
    }
}
