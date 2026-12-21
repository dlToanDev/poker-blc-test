const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("PokerHand Library — Texas Hold'em 5-of-7 Evaluator, Tie-Break & Fisher–Yates", function () {
  // rank 2..14 (14=A), suit 0=♠, 1=♥, 2=♦, 3=♣
  function card(rank, suit) {
    return suit * 13 + (rank - 2);
  }

  async function deployHarnessFixture() {
    const Harness = await ethers.getContractFactory("PokerHandHarness");
    const harness = await Harness.deploy();
    await harness.waitForDeployment();
    return { harness };
  }

  it("decodes card IDs 0..51 accurately and rejects >= 52", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    expect(await harness.decodeCard(0)).to.deep.equal([2n, 0n]);
    expect(await harness.decodeCard(12)).to.deep.equal([14n, 0n]);
    expect(await harness.decodeCard(13)).to.deep.equal([2n, 1n]);
    expect(await harness.decodeCard(51)).to.deep.equal([14n, 3n]);

    await expect(harness.decodeCard(52)).to.be.revertedWithCustomError(harness, "InvalidCard");
  });

  it("rejects out-of-range or duplicate cards in evaluate5 and evaluateBestOf7", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    await expect(harness.evaluate5([0, 1, 2, 3, 52])).to.be.revertedWithCustomError(
      harness,
      "InvalidCard"
    );
    await expect(harness.evaluate5([5, 5, 10, 11, 12])).to.be.revertedWithCustomError(
      harness,
      "DuplicateCard"
    );
    await expect(
      harness.evaluateBestOf7([0, 1], [1, 2, 3, 4, 5])
    ).to.be.revertedWithCustomError(harness, "DuplicateCard");
  });

  it("ranks all 9 Texas Hold'em categories strictly from Royal Flush down to High Card", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    // 8: Royal Flush 10♠ J♠ Q♠ K♠ A♠
    const royal = await harness.evaluate5([card(10, 0), card(11, 0), card(12, 0), card(13, 0), card(14, 0)]);
    // 8: Wheel Straight Flush A♥ 2♥ 3♥ 4♥ 5♥
    const sfWheel = await harness.evaluate5([card(14, 1), card(2, 1), card(3, 1), card(4, 1), card(5, 1)]);
    // 7: Four of a Kind K-K-K-K-A
    const quads = await harness.evaluate5([card(13, 0), card(13, 1), card(13, 2), card(13, 3), card(14, 0)]);
    // 6: Full House Q-Q-Q-A-A
    const fullHouse = await harness.evaluate5([card(12, 0), card(12, 1), card(12, 2), card(14, 0), card(14, 1)]);
    // 5: Flush A♣ J♣ 9♣ 6♣ 2♣
    const flush = await harness.evaluate5([card(14, 3), card(11, 3), card(9, 3), card(6, 3), card(2, 3)]);
    // 4: Straight 10-J-Q-K-A offsuit
    const stHigh = await harness.evaluate5([card(10, 0), card(11, 1), card(12, 2), card(13, 3), card(14, 0)]);
    // 4: Wheel Straight A-2-3-4-5 offsuit
    const stWheel = await harness.evaluate5([card(14, 0), card(2, 1), card(3, 2), card(4, 3), card(5, 0)]);
    // 3: Three of a Kind A-A-A-K-Q
    const trips = await harness.evaluate5([card(14, 0), card(14, 1), card(14, 2), card(13, 0), card(12, 1)]);
    // 2: Two Pair A-A-K-K-Q
    const twoPair = await harness.evaluate5([card(14, 0), card(14, 1), card(13, 0), card(13, 1), card(12, 2)]);
    // 1: One Pair A-A-K-Q-J
    const onePair = await harness.evaluate5([card(14, 0), card(14, 1), card(13, 2), card(12, 3), card(11, 0)]);
    // 0: High Card A-K-Q-J-9
    const highCard = await harness.evaluate5([card(14, 0), card(13, 1), card(12, 2), card(11, 3), card(9, 0)]);

    const ordered = [
      [royal, 8n],
      [sfWheel, 8n],
      [quads, 7n],
      [fullHouse, 6n],
      [flush, 5n],
      [stHigh, 4n],
      [stWheel, 4n],
      [trips, 3n],
      [twoPair, 2n],
      [onePair, 1n],
      [highCard, 0n]
    ];

    for (let i = 0; i < ordered.length; i++) {
      expect(ordered[i][0].category).to.equal(ordered[i][1]);
      if (i > 0) {
        expect(ordered[i - 1][0].score).to.be.gt(ordered[i][0].score);
      }
    }
  });

  it("evaluates best 5-of-7 accurately and treats suits as equal on ties", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    // Board has 4 spades + 1 heart; Player 1 holds A♠ 2♦ -> Ace-high Flush; Player 2 holds K♠ Q♠ -> King-high Flush
    const board = [card(10, 0), card(8, 0), card(5, 0), card(3, 0), card(14, 1)];
    const p1 = await harness.evaluateBestOf7([card(14, 0), card(2, 2)], board);
    const p2 = await harness.evaluateBestOf7([card(13, 0), card(12, 0)], board);
    expect(p1.category).to.equal(5n);
    expect(p2.category).to.equal(5n);
    expect(p1.score).to.be.gt(p2.score);

    // Same board Royal Flush plays the board -> exact tie regardless of hole cards
    const royalBoard = [card(10, 0), card(11, 0), card(12, 0), card(13, 0), card(14, 0)];
    const tieA = await harness.evaluateBestOf7([card(2, 1), card(3, 2)], royalBoard);
    const tieB = await harness.evaluateBestOf7([card(9, 3), card(8, 1)], royalBoard);
    expect(tieA.category).to.equal(8n);
    expect(tieA.score).to.equal(tieB.score);
  });

  it("dealHoldem produces unique valid cards (2*playerCount + 5) for 2, 3, and 4 players", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    for (const playerCount of [2, 3, 4]) {
      for (let s = 0; s < 10; s++) {
        const seed = ethers.keccak256(ethers.toUtf8Bytes(`holdem-${playerCount}-${s}`));
        const [holeCards, communityCards] = await harness.dealHoldem(seed, playerCount);
        const seen = new Set();

        for (let p = 0; p < playerCount; p++) {
          for (let k = 0; k < 2; k++) {
            const c = Number(holeCards[p][k]);
            expect(c).to.be.gte(0).and.lt(52);
            expect(seen.has(c)).to.equal(false);
            seen.add(c);
          }
        }
        for (let b = 0; b < 5; b++) {
          const c = Number(communityCards[b]);
          expect(c).to.be.gte(0).and.lt(52);
          expect(seen.has(c)).to.equal(false);
          seen.add(c);
        }
        expect(seen.size).to.equal(playerCount * 2 + 5);
      }
    }
  });

  it("computePayouts splits pot with seat-order remainder", async function () {
    const { harness } = await loadFixture(deployHarnessFixture);

    expect(await harness.computePayouts(40, 3)).to.deep.equal([14n, 13n, 13n]);
    expect(await harness.computePayouts(30, 2)).to.deep.equal([15n, 15n]);
    expect(await harness.computePayouts(20, 2)).to.deep.equal([10n, 10n]);
  });
});
