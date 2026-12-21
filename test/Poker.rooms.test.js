const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Poker — Rooms & Waiting Flow (T04–T07, T09–T15, T28, T35)", function () {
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

  async function deployAndRegisterFixture() {
    const [p1, p2, p3, p4, p5, outsider] = await ethers.getSigners();
    const Poker = await ethers.getContractFactory("Poker");
    const poker = await Poker.deploy();
    await poker.waitForDeployment();

    for (const signer of [p1, p2, p3, p4, p5, outsider]) {
      await poker.connect(signer).register();
    }
    return { poker, p1, p2, p3, p4, p5, outsider };
  }

  it("T04: creates a room with ID > 0, 1 seat, pot = 10, host balance = 990", async function () {
    const { poker, p1 } = await loadFixture(deployAndRegisterFixture);

    await expect(poker.connect(p1).createRoom())
      .to.emit(poker, "RoomCreated")
      .withArgs(1n, p1.address);

    const room = await poker.getRoom(1);
    expect(room.id).to.equal(1n);
    expect(room.host).to.equal(p1.address);
    expect(room.state).to.equal(GameState.Waiting);
    expect(room.pot).to.equal(10n);
    expect(room.totalPot).to.equal(10n);
    expect(room.playerCount).to.equal(1n);

    const seats = await poker.getSeats(1);
    expect(seats[0].player).to.equal(p1.address);
    expect(seats[1].player).to.equal(ethers.ZeroAddress);

    const player = await poker.getPlayer(p1.address);
    expect(player.balance).to.equal(990n);
    expect(player.activeRoomId).to.equal(1n);
  });

  it("T05 & T06: allows up to 4 players (pot = 40) and rejects 5th player with RoomFull", async function () {
    const { poker, p1, p2, p3, p4, p5 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await expect(poker.connect(p2).joinRoom(1))
      .to.emit(poker, "PlayerJoined")
      .withArgs(1n, p2.address);
    await poker.connect(p3).joinRoom(1);
    await poker.connect(p4).joinRoom(1);

    const room = await poker.getRoom(1);
    expect(room.playerCount).to.equal(4n);
    expect(room.pot).to.equal(40n);

    await expect(poker.connect(p5).joinRoom(1)).to.be.revertedWithCustomError(
      poker,
      "RoomFull"
    );
  });

  it("T07: prevents a player already in an active room from creating or joining another", async function () {
    const { poker, p1, p2 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).createRoom();

    await expect(poker.connect(p1).createRoom()).to.be.revertedWithCustomError(
      poker,
      "AlreadyInRoom"
    );
    await expect(poker.connect(p1).joinRoom(2)).to.be.revertedWithCustomError(
      poker,
      "AlreadyInRoom"
    );
    await expect(poker.connect(p1).joinRoom(1)).to.be.revertedWithCustomError(
      poker,
      "AlreadyInRoom"
    );
  });

  it("T09: prevents outsider from starting or leaving a room", async function () {
    const { poker, p1, p2, outsider } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);

    await expect(poker.connect(outsider).startGame(1)).to.be.revertedWithCustomError(
      poker,
      "NotHost"
    );
    await expect(poker.connect(p2).startGame(1)).to.be.revertedWithCustomError(
      poker,
      "NotHost"
    );
    await expect(poker.connect(outsider).leaveRoom(1)).to.be.revertedWithCustomError(
      poker,
      "NotMember"
    );
    await expect(poker.connect(outsider).cancelWaiting(1)).to.be.revertedWithCustomError(
      poker,
      "NotHost"
    );
  });

  it("T10: prevents host from starting when only 1 player is in the room", async function () {
    const { poker, p1 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await expect(poker.connect(p1).startGame(1)).to.be.revertedWithCustomError(
      poker,
      "NotEnoughPlayers"
    );
  });

  it("T11: starts game with 2, 3, and 4 players and transitions to Committing with deadline", async function () {
    const { poker, p1, p2, p3, p4, p5, outsider } = await loadFixture(deployAndRegisterFixture);

    // 2 players
    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await expect(poker.connect(p1).startGame(1))
      .to.emit(poker, "GameStarted")
      .withArgs(1n, 2n);
    const room1 = await poker.getRoom(1);
    expect(room1.state).to.equal(GameState.Committing);
    expect(room1.deadline).to.be.gt(0n);

    // 3 players (separate players)
    await poker.connect(p3).createRoom();
    await poker.connect(p4).joinRoom(2);
    await poker.connect(p5).joinRoom(2);
    await expect(poker.connect(p3).startGame(2))
      .to.emit(poker, "GameStarted")
      .withArgs(2n, 3n);
    const room2 = await poker.getRoom(2);
    expect(room2.state).to.equal(GameState.Committing);

    // 4 players in fresh contract
    const Poker = await ethers.getContractFactory("Poker");
    const poker4 = await Poker.deploy();
    for (const s of [p1, p2, p3, p4]) await poker4.connect(s).register();
    await poker4.connect(p1).createRoom();
    await poker4.connect(p2).joinRoom(1);
    await poker4.connect(p3).joinRoom(1);
    await poker4.connect(p4).joinRoom(1);
    await expect(poker4.connect(p1).startGame(1))
      .to.emit(poker4, "GameStarted")
      .withArgs(1n, 4n);
    const room4 = await poker4.getRoom(1);
    expect(room4.state).to.equal(GameState.Committing);
    expect(room4.playerCount).to.equal(4n);
    expect(outsider.address).to.be.properAddress;
  });

  it("T12: disallows joining, leaving, or cancelWaiting once game has started", async function () {
    const { poker, p1, p2, p3 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p1).startGame(1);

    await expect(poker.connect(p3).joinRoom(1)).to.be.revertedWithCustomError(
      poker,
      "InvalidState"
    );
    await expect(poker.connect(p2).leaveRoom(1)).to.be.revertedWithCustomError(
      poker,
      "InvalidState"
    );
    await expect(poker.connect(p1).cancelWaiting(1)).to.be.revertedWithCustomError(
      poker,
      "InvalidState"
    );
  });

  it("T13: non-host leaves Waiting, gets refunded 10, seats compact cleanly, activeRoom resets", async function () {
    const { poker, p1, p2, p3 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p3).joinRoom(1);

    // Host cannot call leaveRoom
    await expect(poker.connect(p1).leaveRoom(1)).to.be.revertedWithCustomError(
      poker,
      "HostCannotLeave"
    );

    // p2 leaves (middle seat)
    await expect(poker.connect(p2).leaveRoom(1))
      .to.emit(poker, "PlayerLeft")
      .withArgs(1n, p2.address)
      .and.to.emit(poker, "Payout")
      .withArgs(1n, p2.address, 10n);

    const room = await poker.getRoom(1);
    expect(room.playerCount).to.equal(2n);
    expect(room.pot).to.equal(20n);
    expect(room.totalPot).to.equal(20n);

    const seats = await poker.getSeats(1);
    expect(seats[0].player).to.equal(p1.address);
    expect(seats[1].player).to.equal(p3.address);
    expect(seats[2].player).to.equal(ethers.ZeroAddress);

    const p2Info = await poker.getPlayer(p2.address);
    expect(p2Info.balance).to.equal(1000n);
    expect(p2Info.activeRoomId).to.equal(0n);
  });

  it("T14: host cancels Waiting, refunds all members, marks room Cancelled (HostCancelled)", async function () {
    const { poker, p1, p2, p3 } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);
    await poker.connect(p3).joinRoom(1);

    await expect(poker.connect(p1).cancelWaiting(1))
      .to.emit(poker, "RoomCancelled")
      .withArgs(1n, FinishReason.HostCancelled);

    const room = await poker.getRoom(1);
    expect(room.state).to.equal(GameState.Cancelled);
    expect(room.finishReason).to.equal(FinishReason.HostCancelled);
    expect(room.pot).to.equal(0n);
    expect(room.totalPot).to.equal(30n);
    expect(room.winnerCount).to.equal(0n);

    const seats = await poker.getSeats(1);
    for (let i = 0; i < 3; i++) {
      expect(seats[i].payout).to.equal(10n);
    }

    for (const s of [p1, p2, p3]) {
      const info = await poker.getPlayer(s.address);
      expect(info.balance).to.equal(1000n);
      expect(info.activeRoomId).to.equal(0n);
    }
  });

  it("T15: reverts with RoomNotFound on non-existent room IDs (0 and > roomCount)", async function () {
    const { poker, p1 } = await loadFixture(deployAndRegisterFixture);

    await expect(poker.getRoom(0)).to.be.revertedWithCustomError(poker, "RoomNotFound");
    await expect(poker.getRoom(1)).to.be.revertedWithCustomError(poker, "RoomNotFound");
    await expect(poker.getSeats(99)).to.be.revertedWithCustomError(poker, "RoomNotFound");
    await expect(poker.connect(p1).joinRoom(1)).to.be.revertedWithCustomError(
      poker,
      "RoomNotFound"
    );
    await expect(poker.connect(p1).startGame(1)).to.be.revertedWithCustomError(
      poker,
      "RoomNotFound"
    );
    await expect(poker.connect(p1).cancelWaiting(1)).to.be.revertedWithCustomError(
      poker,
      "RoomNotFound"
    );
    expect(await poker.roomCount()).to.equal(0n);
  });

  it("T28: allows anyone to cancel expired Waiting room and refunds all players", async function () {
    const { poker, p1, p2, outsider } = await loadFixture(deployAndRegisterFixture);

    await poker.connect(p1).createRoom();
    await poker.connect(p2).joinRoom(1);

    const waitingTimeout = await poker.WAITING_TIMEOUT();
    await time.increase(Number(waitingTimeout));

    // Actions before deadline fail now
    await expect(poker.connect(p1).startGame(1)).to.be.revertedWithCustomError(
      poker,
      "DeadlinePassed"
    );
    await expect(poker.connect(p2).leaveRoom(1)).to.be.revertedWithCustomError(
      poker,
      "DeadlinePassed"
    );

    // Outsider can cancel expired Waiting room
    await expect(poker.connect(outsider).cancelWaiting(1))
      .to.emit(poker, "RoomCancelled")
      .withArgs(1n, FinishReason.WaitingTimeout);

    const room = await poker.getRoom(1);
    expect(room.state).to.equal(GameState.Cancelled);
    expect(room.finishReason).to.equal(FinishReason.WaitingTimeout);
    expect(room.pot).to.equal(0n);
    expect((await poker.getPlayer(p1.address)).balance).to.equal(1000n);
    expect((await poker.getPlayer(p2.address)).balance).to.equal(1000n);
    expect((await poker.getPlayer(p1.address)).activeRoomId).to.equal(0n);
    expect((await poker.getPlayer(p2.address)).activeRoomId).to.equal(0n);
  });

  it("T35: paginates rooms accurately and enforces limit 1..20", async function () {
    const { poker, p1 } = await loadFixture(deployAndRegisterFixture);

    // Create and cancel 5 rooms so p1 can keep creating
    for (let i = 1; i <= 5; i++) {
      await poker.connect(p1).createRoom();
      await poker.connect(p1).cancelWaiting(i);
    }

    await expect(poker.getRooms(0, 0)).to.be.revertedWithCustomError(
      poker,
      "InvalidPagination"
    );
    await expect(poker.getRooms(0, 21)).to.be.revertedWithCustomError(
      poker,
      "InvalidPagination"
    );

    const page1 = await poker.getRooms(0, 2);
    expect(page1.length).to.equal(2);
    expect(page1[0].id).to.equal(1n);
    expect(page1[1].id).to.equal(2n);

    const page2 = await poker.getRooms(2, 2);
    expect(page2.length).to.equal(2);
    expect(page2[0].id).to.equal(3n);
    expect(page2[1].id).to.equal(4n);

    const page3 = await poker.getRooms(4, 20);
    expect(page3.length).to.equal(1);
    expect(page3[0].id).to.equal(5n);

    const empty = await poker.getRooms(5, 10);
    expect(empty.length).to.equal(0);
  });
});
