// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PokerHand
 * @notice Thư viện thuần túy (pure) cho Texas Hold'em Poker:
 *         - Mã hóa bộ bài 52 lá (0..51)
 *         - Chia bài không trùng bằng Fisher-Yates (2 lá riêng/người + 5 lá bài chung)
 *         - Đánh giá bộ 5 lá mạnh nhất từ 7 lá (2 lá riêng + 5 lá chung) đủ 9 hạng bài
 *         - Chia pot nguyên có xử lý phần dư theo thứ tự ghế
 */
library PokerHand {
    uint8 internal constant DECK_SIZE = 52;
    uint8 internal constant HOLE_SIZE = 2;
    uint8 internal constant BOARD_SIZE = 5;

    // 9 hạng bài Texas Hold'em (0 = yếu nhất -> 8 = mạnh nhất)
    uint8 internal constant CATEGORY_HIGH_CARD = 0;       // Mậu thầu
    uint8 internal constant CATEGORY_ONE_PAIR = 1;        // Một đôi
    uint8 internal constant CATEGORY_TWO_PAIR = 2;        // Hai đôi
    uint8 internal constant CATEGORY_THREE_OF_A_KIND = 3; // Sám cô
    uint8 internal constant CATEGORY_STRAIGHT = 4;        // Sảnh
    uint8 internal constant CATEGORY_FLUSH = 5;           // Thùng
    uint8 internal constant CATEGORY_FULL_HOUSE = 6;      // Cù lũ
    uint8 internal constant CATEGORY_FOUR_OF_A_KIND = 7;  // Tứ quý
    uint8 internal constant CATEGORY_STRAIGHT_FLUSH = 8;  // Thùng phá sảnh (gồm Sảnh chúa)

    uint256 private constant B1 = 15;
    uint256 private constant B2 = 225;     // 15^2
    uint256 private constant B3 = 3375;    // 15^3
    uint256 private constant B4 = 50625;   // 15^4
    uint256 private constant B5 = 759375;  // 15^5

    error InvalidCard();
    error DuplicateCard();
    error InvalidPlayerCount();
    error InvalidRecipientCount();

    /**
     * @notice Giải mã cardId (0..51) thành rank (2..14, với 14=A) và suit (0=♠, 1=♥, 2=♦, 3=♣).
     */
    function decodeCard(uint8 cardId) internal pure returns (uint8 rank, uint8 suit) {
        if (cardId >= DECK_SIZE) revert InvalidCard();
        rank = (cardId % 13) + 2;
        suit = cardId / 13;
    }

    /**
     * @notice Chia bài Texas Hold'em không trùng bằng Fisher-Yates:
     *         - Mỗi người chơi nhận 2 lá bài riêng (holeCards)
     *         - Giữa bàn có 5 lá bài chung (communityCards: Flop 0..2, Turn 3, River 4)
     */
    function dealHoldem(
        bytes32 finalSeed,
        uint8 playerCount
    )
        internal
        pure
        returns (uint8[2][4] memory holeCards, uint8[5] memory communityCards)
    {
        if (playerCount < 2 || playerCount > 4) revert InvalidPlayerCount();

        uint8[52] memory deck;
        for (uint8 i = 0; i < DECK_SIZE; i++) {
            deck[i] = i;
        }

        uint8 totalToDeal = playerCount * HOLE_SIZE + BOARD_SIZE;
        for (uint8 i = 0; i < totalToDeal; i++) {
            uint256 rnd = uint256(keccak256(abi.encode(finalSeed, i)));
            uint8 j = uint8(i + (rnd % (DECK_SIZE - i)));
            (deck[i], deck[j]) = (deck[j], deck[i]);
        }

        uint8 cursor = 0;
        for (uint8 seat = 0; seat < playerCount; seat++) {
            holeCards[seat][0] = deck[cursor++];
            holeCards[seat][1] = deck[cursor++];
        }
        for (uint8 k = 0; k < BOARD_SIZE; k++) {
            communityCards[k] = deck[cursor++];
        }
    }

    /**
     * @notice Tìm bộ 5 lá mạnh nhất trong 7 lá (2 lá riêng + 5 lá bài chung) bằng cách xét toàn bộ 21 tổ hợp C(7,5).
     */
    function evaluateBestOf7(
        uint8[2] memory hole,
        uint8[5] memory board
    ) internal pure returns (uint256 bestScore, uint8 bestCategory) {
        uint8[7] memory all;
        all[0] = hole[0];
        all[1] = hole[1];
        all[2] = board[0];
        all[3] = board[1];
        all[4] = board[2];
        all[5] = board[3];
        all[6] = board[4];

        // Kiểm tra hợp lệ và không trùng trên toàn bộ 7 lá
        for (uint8 i = 0; i < 7; i++) {
            if (all[i] >= DECK_SIZE) revert InvalidCard();
            for (uint8 j = i + 1; j < 7; j++) {
                if (all[i] == all[j]) revert DuplicateCard();
            }
        }

        uint8[5] memory hand;
        for (uint8 skipA = 0; skipA < 7; skipA++) {
            for (uint8 skipB = skipA + 1; skipB < 7; skipB++) {
                uint8 idx = 0;
                for (uint8 k = 0; k < 7; k++) {
                    if (k != skipA && k != skipB) {
                        hand[idx++] = all[k];
                    }
                }
                (uint256 sc, uint8 cat) = evaluate5(hand);
                if (sc > bestScore) {
                    bestScore = sc;
                    bestCategory = cat;
                }
            }
        }
    }

    /**
     * @notice Đánh giá chính xác 1 bộ 5 lá Texas Hold'em theo cơ số 15.
     *         Hỗ trợ đầy đủ sảnh thấp A-2-3-4-5 (high = 5) và sảnh chúa 10-J-Q-K-A (high = 14).
     */
    function evaluate5(uint8[5] memory cards) internal pure returns (uint256 score, uint8 category) {
        for (uint8 i = 0; i < 5; i++) {
            if (cards[i] >= DECK_SIZE) revert InvalidCard();
            for (uint8 j = i + 1; j < 5; j++) {
                if (cards[i] == cards[j]) revert DuplicateCard();
            }
        }

        bool isFlush = (cards[0] / 13 == cards[1] / 13) &&
            (cards[1] / 13 == cards[2] / 13) &&
            (cards[2] / 13 == cards[3] / 13) &&
            (cards[3] / 13 == cards[4] / 13);

        uint8[5] memory r;
        for (uint8 i = 0; i < 5; i++) {
            r[i] = (cards[i] % 13) + 2;
        }
        // Sắp xếp giảm dần r[0] >= r[1] >= r[2] >= r[3] >= r[4]
        for (uint8 i = 0; i < 5; i++) {
            for (uint8 j = i + 1; j < 5; j++) {
                if (r[i] < r[j]) {
                    (r[i], r[j]) = (r[j], r[i]);
                }
            }
        }

        // Kiểm tra sảnh (Straight)
        uint8 straightHigh = 0;
        if (
            r[0] == r[1] + 1 &&
            r[1] == r[2] + 1 &&
            r[2] == r[3] + 1 &&
            r[3] == r[4] + 1
        ) {
            straightHigh = r[0];
        } else if (r[0] == 14 && r[1] == 5 && r[2] == 4 && r[3] == 3 && r[4] == 2) {
            // Wheel straight A-2-3-4-5
            straightHigh = 5;
        }

        if (isFlush && straightHigh != 0) {
            return (_encodeScore(CATEGORY_STRAIGHT_FLUSH, straightHigh, 0, 0, 0, 0), CATEGORY_STRAIGHT_FLUSH);
        }

        // Đếm tần suất xuất hiện từng rank (0..14)
        uint8[15] memory counts;
        for (uint8 i = 0; i < 5; i++) {
            counts[r[i]] += 1;
        }

        uint8 quadRank = 0;
        uint8 tripsRank = 0;
        uint8 highPair = 0;
        uint8 lowPair = 0;
        uint8[5] memory singles;
        uint8 singleCount = 0;

        for (uint8 rk = 14; rk >= 2; rk--) {
            uint8 cnt = counts[rk];
            if (cnt == 4) {
                quadRank = rk;
            } else if (cnt == 3) {
                tripsRank = rk;
            } else if (cnt == 2) {
                if (highPair == 0) highPair = rk;
                else lowPair = rk;
            } else if (cnt == 1) {
                singles[singleCount++] = rk;
            }
        }

        if (quadRank != 0) {
            return (_encodeScore(CATEGORY_FOUR_OF_A_KIND, quadRank, singles[0], 0, 0, 0), CATEGORY_FOUR_OF_A_KIND);
        }
        if (tripsRank != 0 && highPair != 0) {
            return (_encodeScore(CATEGORY_FULL_HOUSE, tripsRank, highPair, 0, 0, 0), CATEGORY_FULL_HOUSE);
        }
        if (isFlush) {
            return (_encodeScore(CATEGORY_FLUSH, r[0], r[1], r[2], r[3], r[4]), CATEGORY_FLUSH);
        }
        if (straightHigh != 0) {
            return (_encodeScore(CATEGORY_STRAIGHT, straightHigh, 0, 0, 0, 0), CATEGORY_STRAIGHT);
        }
        if (tripsRank != 0) {
            return (_encodeScore(CATEGORY_THREE_OF_A_KIND, tripsRank, singles[0], singles[1], 0, 0), CATEGORY_THREE_OF_A_KIND);
        }
        if (highPair != 0 && lowPair != 0) {
            return (_encodeScore(CATEGORY_TWO_PAIR, highPair, lowPair, singles[0], 0, 0), CATEGORY_TWO_PAIR);
        }
        if (highPair != 0) {
            return (_encodeScore(CATEGORY_ONE_PAIR, highPair, singles[0], singles[1], singles[2], 0), CATEGORY_ONE_PAIR);
        }
        return (_encodeScore(CATEGORY_HIGH_CARD, r[0], r[1], r[2], r[3], r[4]), CATEGORY_HIGH_CARD);
    }

    /**
     * @notice Tính mức chia pot theo quy tắc chia nguyên; phần dư cộng lần lượt theo thứ tự ghế.
     */
    function computePayouts(
        uint256 pot,
        uint8 recipientCount
    ) internal pure returns (uint256[] memory payouts) {
        if (recipientCount == 0 || recipientCount > 4) revert InvalidRecipientCount();
        payouts = new uint256[](recipientCount);
        uint256 baseShare = pot / recipientCount;
        uint256 remainder = pot % recipientCount;
        for (uint8 i = 0; i < recipientCount; i++) {
            payouts[i] = baseShare + (i < remainder ? 1 : 0);
        }
    }

    function _encodeScore(
        uint8 category,
        uint8 t1,
        uint8 t2,
        uint8 t3,
        uint8 t4,
        uint8 t5
    ) private pure returns (uint256) {
        return uint256(category) * B5
            + uint256(t1) * B4
            + uint256(t2) * B3
            + uint256(t3) * B2
            + uint256(t4) * B1
            + uint256(t5);
    }
}
