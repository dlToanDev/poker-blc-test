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

describe("Poker — Texas Hold'em Commit–Reveal, Betting Streets, Showdown, FoldWin & Invariant", function () {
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

  async function setupToPreFlop(poker, chainId, contractAddress, players, seedTag = "holdem") {
    await poker.connect(players[0]).createRoom();
    const roomId = await poker.roomCount();
    for (let i = 1; i < players.length; i++) {
      await poker.connect(players[i]).joinRoom(roomId);
    }
    await poker.connect(players[0]).startGame(roomId);

    const secrets = players.map((_, i) =>
      ethers.keccak256(ethers.toUtf8Bytes(`${seedTag}-${roomId}-${i}`))
    );
    for (let i = 0; i < players.length; i++) {
      const c = jsComputeCommitment(chainId, contractAddress, roomId, players[i].address, secrets[i]);
      await poker.connect(players[i]).commitSeed(roomId, c);
    }
    for (let i = 0; i < players.length; i++) {
      await poker.connect(players[i]).revealSeed(roomId, secrets[i]);
    }
    return { roomId, secrets };
  }

  it("matches JS commitment hash with Solidity computeCommitment", async function () {
    const { poker, chainId, contractAddress, p1 } = await loadFixture(deployRegisteredFixture);
    const secret = "0x11223344556677889900aabbccddeeff00112233445566778899aabbccddeeff";
    expect(jsComputeCommitment(chainId, contractAddress, 1n, p1.address, secret)).to.equal(
      await poker.computeCommitment(1n, p1.address, secret)
    );
  });

  it("plays a full 4-player Texas Hold'em hand (PreFlop -> Flop -> Turn -> River -> Showdown) with Check, Raise, Call, and Fold", async function () {
    const { poker, chainId, contractAddress, p1, p2, p3, p4, outsider } = await loadFixture(
      deployRegisteredFixture
    );
    const group = [p1, p2, p3, p4];
    const { roomId } = await setupToPreFlop(poker, chainId, contractAddress, group, "full4p");

    // PreFlop: 0 board cards revealed, pot = 40 (antes), turn = seat 0 (p1)
    let room = await poker.getRoom(roomId);
    expect(room.state).to.equal(GameState.PreFlop);
    expect(room.revealedBoardCount).to.equal(0n);
    expect(room.pot).to.equal(40n);
    expect(room.currentTurnSeat).to.equal(0n);

    // Out-of-turn and outsider rejected
    await expect(poker.connect(p2).check(roomId)).to.be.revertedWithCustomError(
      poker,
      "NotYourTurn"
    );
    await expect(poker.connect(outsider).check(roomId)).to.be.revertedWithCustomError(
      poker,
      "NotMember"
    );
    // Nothing to call yet
    await expect(poker.connect(p1).call(roomId)).to.be.revertedWithCustomError(
      poker,
      "NothingToCall"
    );

    // PreFlop betting: p1 raises +20, p2 calls 20, p3 folds, p4 calls 20 -> advances to Flop!
    await expect(poker.connect(p1).raise(roomId, 5)).to.be.revertedWithCustomError(
      poker,
      "InvalidRaise"
    );
    await poker.connect(p1).raise(roomId, 20);
    // Facing a raise, p2 cannot check
    await expect(poker.connect(p2).check(roomId)).to.be.revertedWithCustomError(
      poker,
      "MustCallOrFold"
    );
    await poker.connect(p2).call(roomId);
    await poker.connect(p3).fold(roomId);
    await poker.connect(p4).call(roomId);

    // Flop: 3 board cards revealed, pot = 40 + 20*3 = 100
    room = await poker.getRoom(roomId);
    expect(room.state).to.equal(GameState.Flop);
    expect(room.revealedBoardCount).to.equal(3n);
    expect(room.pot).to.equal(100n);
    expect(room.currentBet).to.equal(0n);

    // Flop: p1 checks, p2 checks, p4 checks (p3 folded so skipped!) -> Turn!
    await poker.connect(p1).check(roomId);
    await poker.connect(p2).check(roomId);
    await poker.connect(p4).check(roomId);

    // Turn: 4 board cards revealed
    room = await poker.getRoom(roomId);
    expect(room.state).to.equal(GameState.Turn);
    expect(room.revealedBoardCount).to.equal(4n);

    // Turn: p1 checks, p2 raises +30, p4 calls 30, p1 calls 30 -> River! (pot = 100 + 90 = 190)
    await poker.connect(p1).check(roomId);
    await poker.connect(p2).raise(roomId, 30);
    await poker.connect(p4).call(roomId);
    await poker.connect(p1).call(roomId);

    // River: 5 board cards revealed
    room = await poker.getRoom(roomId);
    expect(room.state).to.equal(GameState.River);
    expect(room.revealedBoardCount).to.equal(5n);
    expect(room.pot).to.equal(190n);

    // River: p1 checks, p2 checks, p4 checks -> Showdown!
    await poker.connect(p1).check(roomId);
    await poker.connect(p2).check(roomId);
    await poker.connect(p4).check(roomId);

    room = await poker.getRoom(roomId);
    const seats = await poker.getSeats(roomId);
    expect(room.state).to.equal(GameState.Finished);
    expect(room.finishReason).to.equal(FinishReason.Showdown);
    expect(room.pot).to.equal(0n);
    expect(room.totalPot).to.equal(190n);
    expect(room.winnerCount).to.be.gte(1n);

    // Verify all 13 dealt cards (4*2 + 5) are unique and 0..51
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      seen.add(Number(seats[i].holeCards[0]));
      seen.add(Number(seats[i].holeCards[1]));
    }
    for (let b = 0; b < 5; b++) {
      seen.add(Number(room.communityCards[b]));
    }
    expect(seen.size).to.equal(13);

    // Folded player p3 never wins
    expect(seats[2].folded).to.equal(true);
    expect(seats[2].payout).to.equal(0n);

    // Total payout == 190 & point conservation invariant == 4000
    let sumPayout = 0n;
    let sumBalances = 0n;
    for (let i = 0; i < 4; i++) {
      sumPayout += seats[i].payout;
      const pInfo = await poker.getPlayer(group[i].address);
      expect(pInfo.activeRoomId).to.equal(0n);
      expect(pInfo.gamesPlayed).to.equal(1n);
      sumBalances += pInfo.balance;
    }
    expect(sumPayout).to.equal(190n);
    expect(sumBalances).to.equal(4000n);
  });

  it("awards pot immediately on FoldWin when all opponents fold", async function () {
    const { poker, chainId, contractAddress, p1, p2, p3 } = await loadFixture(
      deployRegisteredFixture
    );
    const { roomId } = await setupToPreFlop(poker, chainId, contractAddress, [p1, p2, p3], "foldwin");

    await poker.connect(p1).raise(roomId, 40);
    await poker.connect(p2).fold(roomId);
    await poker.connect(p3).fold(roomId);

    const room = await poker.getRoom(roomId);
    const seats = await poker.getSeats(roomId);
    expect(room.state).to.equal(GameState.Finished);
    expect(room.finishReason).to.equal(FinishReason.FoldWin);
    expect(room.totalPot).to.equal(70n); // 30 ante + 40 raise
    expect(room.pot).to.equal(0n);
    expect(room.winnerCount).to.equal(1n);
    expect(room.winners[0]).to.equal(p1.address);
    expect(seats[0].payout).to.equal(70n);

    expect((await poker.getPlayer(p1.address)).balance).to.equal(1020n);
    expect((await poker.getPlayer(p2.address)).balance).to.equal(990n);
    expect((await poker.getPlayer(p3.address)).balance).to.equal(990n);
  });

  it("auto-runs out to Showdown when players go All-In and enforces InsufficientPoints when drained to 0", async function () {
    const { poker, chainId, contractAddress, p1, p2 } = await loadFixture(deployRegisteredFixture);
    const { roomId } = await setupToPreFlop(poker, chainId, contractAddress, [p1, p2], "allin");

    // Max raise equals remaining 990 stack
    const maxRaise = await poker.getMaxRaise(roomId);
    expect(maxRaise).to.equal(990n);

    // Exceeding cap reverts
    await expect(poker.connect(p1).raise(roomId, 991)).to.be.revertedWithCustomError(
      poker,
      "RaiseExceedsTableCap"
    );

    // p1 goes All-In (990), p2 calls (990) -> both all-in -> automatically settles Showdown!
    await poker.connect(p1).raise(roomId, 990);
    await poker.connect(p2).call(roomId);

    const room = await poker.getRoom(roomId);
    expect(room.state).to.equal(GameState.Finished);
    expect(room.finishReason).to.equal(FinishReason.Showdown);
    expect(room.revealedBoardCount).to.equal(5n);
    expect(room.totalPot).to.equal(2000n);
    expect(room.pot).to.equal(0n);

    const b1 = (await poker.getPlayer(p1.address)).balance;
    const b2 = (await poker.getPlayer(p2.address)).balance;
    expect(b1 + b2).to.equal(2000n);

    // If one player won all 2000, the loser with 0 points cannot createRoom (T08!)
    if (b1 === 0n || b2 === 0n) {
      const loser = b1 === 0n ? p1 : p2;
      await expect(poker.connect(loser).createRoom()).to.be.revertedWithCustomError(
        poker,
        "InsufficientPoints"
      );
    }
  });
});
