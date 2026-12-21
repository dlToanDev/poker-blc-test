const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const abiCoder = ethers.AbiCoder.defaultAbiCoder();

function jsComputeCommitment(chainId, contractAddress, roomId, playerAddress, secret) {
  return ethers.keccak256(
    abiCoder.encode(
      ["uint256", "address", "uint256", "address", "bytes32"],
      [chainId, contractAddress, roomId, playerAddress, secret]
    )
  );
}

describe("Poker — Timeout Rules (Commit, Reveal & Betting Turn Timeout)", function () {
  const GameState = {
    Waiting: 0n,
    Committing: 1n,
    Revealing: 2n,
    PreFlop: 3n,
    Flop: 4n,
    Turn: 5n,
    River: 6n,
    Finished: 7n,
    Cancelled: 8n
  };

  const FinishReason = {
    None: 0n,
    Showdown: 1n,
    FoldWin: 2n,
    HostCancelled: 3n,
    WaitingTimeout: 4n,
    CommitTimeout: 5n,
    RevealTimeout: 6n
  };

  async function deployRegisteredFixture() {
    const [p1, p2, p3, p4, outsider] = await ethers.getSigners();
    const Poker = await ethers.getContractFactory("Poker");
    const poker = await Poker.deploy();
    await poker.waitForDeployment();

    for (const s of [p1, p2, p3, p4, outsider]) {
      await poker.connect(s).register();
    }
    const network = await ethers.provider.getNetwork();
    const contractAddress = await poker.getAddress();
    return { poker, chainId: network.chainId, contractAddress, p1, p2, p3, p4, outsider };
  }

  it("Commit timeout splits pot among committed players (40 -> 14/13/13) and penalizes non-committer", async function () {
    const { poker, chainId, contractAddress, p1, p2, p3, p4, outsider } = await loadFixture(
      deployRegisteredFixture
    );

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p3).joinRoom(1);
    await poker.connect(p4).joinRoom(1);
    await poker.connect(p1).startGame(1);

    for (const [idx, s] of [p1, p2, p3].entries()) {
      const secret = ethers.keccak256(ethers.toUtf8Bytes(`commit-partial-${idx}`));
      const comm = jsComputeCommitment(chainId, contractAddress, 1n, s.address, secret);
      await poker.connect(s).commitSeed(1, comm);
    }

    await time.increaseTo((await poker.getRoom(1)).deadline);

    await expect(poker.connect(outsider).claimTimeout(1))
      .to.emit(poker, "RoomCancelled")
      .withArgs(1n, FinishReason.CommitTimeout);

    const seats = await poker.getSeats(1);
    expect(seats[0].payout).to.equal(14n);
    expect(seats[1].payout).to.equal(13n);
    expect(seats[2].payout).to.equal(13n);
    expect(seats[3].payout).to.equal(0n);
  });

  it("Reveal timeout splits pot among revealed players and refunds all if nobody revealed", async function () {
    const { poker, chainId, contractAddress, p1, p2, p3, outsider } = await loadFixture(
      deployRegisteredFixture
    );

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p3).joinRoom(1);
    await poker.connect(p1).startGame(1);

    const secrets = [0, 1, 2].map((i) => ethers.keccak256(ethers.toUtf8Bytes(`rev-to-${i}`)));
    for (let i = 0; i < 3; i++) {
      const player = [p1, p2, p3][i];
      await poker
        .connect(player)
        .commitSeed(1, jsComputeCommitment(chainId, contractAddress, 1n, player.address, secrets[i]));
    }

    await poker.connect(p1).revealSeed(1, secrets[0]);
    await poker.connect(p3).revealSeed(1, secrets[2]);

    await time.increaseTo((await poker.getRoom(1)).deadline);

    await expect(poker.connect(outsider).claimTimeout(1))
      .to.emit(poker, "RoomCancelled")
      .withArgs(1n, FinishReason.RevealTimeout);

    const seats = await poker.getSeats(1);
    expect(seats[0].payout).to.equal(15n);
    expect(seats[1].payout).to.equal(0n);
    expect(seats[2].payout).to.equal(15n);
  });

  it("Betting turn timeout auto-folds stalled player and awards FoldWin in 2-player game", async function () {
    const { poker, chainId, contractAddress, p1, p2, outsider } = await loadFixture(
      deployRegisteredFixture
    );

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p1).startGame(1);

    const s1 = ethers.keccak256(ethers.toUtf8Bytes("turn-to-1"));
    const s2 = ethers.keccak256(ethers.toUtf8Bytes("turn-to-2"));
    await poker.connect(p1).commitSeed(1, jsComputeCommitment(chainId, contractAddress, 1n, p1.address, s1));
    await poker.connect(p2).commitSeed(1, jsComputeCommitment(chainId, contractAddress, 1n, p2.address, s2));
    await poker.connect(p1).revealSeed(1, s1);
    await poker.connect(p2).revealSeed(1, s2);

    // Now PreFlop, p1's turn. Cannot claimTimeout before deadline!
    await expect(poker.connect(outsider).claimTimeout(1)).to.be.revertedWithCustomError(
      poker,
      "DeadlineNotReached"
    );

    // Move past TURN_TIMEOUT -> anyone claims timeout -> p1 auto-folded -> p2 wins 20 pts!
    await time.increaseTo((await poker.getRoom(1)).deadline);
    await poker.connect(outsider).claimTimeout(1);

    const room = await poker.getRoom(1);
    expect(room.state).to.equal(GameState.Finished);
    expect(room.finishReason).to.equal(FinishReason.FoldWin);
    expect(room.winners[0]).to.equal(p2.address);
    expect((await poker.getPlayer(p2.address)).balance).to.equal(1010n);
    expect((await poker.getPlayer(p1.address)).balance).to.equal(990n);
  });
});
