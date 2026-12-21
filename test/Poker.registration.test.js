const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("Poker — Registration (T01–T03)", function () {
  async function deployPokerFixture() {
    const [p1, p2, p3] = await ethers.getSigners();
    const Poker = await ethers.getContractFactory("Poker");
    const poker = await Poker.deploy();
    await poker.waitForDeployment();
    return { poker, p1, p2, p3 };
  }

  it("T01: registers a new player with 1000 points and emits PlayerRegistered", async function () {
    const { poker, p1 } = await loadFixture(deployPokerFixture);

    await expect(poker.connect(p1).register())
      .to.emit(poker, "PlayerRegistered")
      .withArgs(p1.address);

    const player = await poker.getPlayer(p1.address);
    expect(player.registered).to.equal(true);
    expect(player.balance).to.equal(1000n);
    expect(player.gamesPlayed).to.equal(0n);
    expect(player.gamesWon).to.equal(0n);
    expect(player.activeRoomId).to.equal(0n);
  });

  it("T02: reverts when registering twice and keeps balance unchanged", async function () {
    const { poker, p1 } = await loadFixture(deployPokerFixture);

    await poker.connect(p1).register();
    await expect(poker.connect(p1).register()).to.be.revertedWithCustomError(
      poker,
      "AlreadyRegistered"
    );

    const player = await poker.getPlayer(p1.address);
    expect(player.balance).to.equal(1000n);
  });

  it("T03: reverts when unregistered wallet attempts to createRoom or joinRoom", async function () {
    const { poker, p1, p2 } = await loadFixture(deployPokerFixture);

    await expect(poker.connect(p1).createRoom()).to.be.revertedWithCustomError(
      poker,
      "PlayerNotRegistered"
    );

    await poker.connect(p1).register();
    await poker.connect(p1).createRoom();

    await expect(poker.connect(p2).joinRoom(1)).to.be.revertedWithCustomError(
      poker,
      "PlayerNotRegistered"
    );
  });
});
