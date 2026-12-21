// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {PokerHand} from "../libraries/PokerHand.sol";

/**
 * @title PokerHandHarness
 * @notice Hợp đồng phụ trợ CHỈ dùng cho unit test thư viện PokerHand.
 */
contract PokerHandHarness {
    function decodeCard(uint8 cardId) external pure returns (uint8 rank, uint8 suit) {
        return PokerHand.decodeCard(cardId);
    }

    function evaluate5(uint8[5] memory cards) external pure returns (uint256 score, uint8 category) {
        return PokerHand.evaluate5(cards);
    }

    function evaluateBestOf7(
        uint8[2] memory hole,
        uint8[5] memory board
    ) external pure returns (uint256 score, uint8 category) {
        return PokerHand.evaluateBestOf7(hole, board);
    }

    function dealHoldem(
        bytes32 finalSeed,
        uint8 playerCount
    ) external pure returns (uint8[2][4] memory holeCards, uint8[5] memory communityCards) {
        return PokerHand.dealHoldem(finalSeed, playerCount);
    }

    function computePayouts(
        uint256 pot,
        uint8 recipientCount
    ) external pure returns (uint256[] memory) {
        return PokerHand.computePayouts(pot, recipientCount);
    }
}
