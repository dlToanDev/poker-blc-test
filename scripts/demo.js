const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const hre = require("hardhat");

const ALLOWED_LOCAL_CHAIN_ID = 31338n;

const RANK_LABELS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const SUIT_SYMBOLS = ["♠", "♥", "♦", "♣"];
const CATEGORY_NAMES = [
  "Mậu thầu (High Card)",
  "Một đôi (One Pair)",
  "Hai đôi (Two Pair)",
  "Sám cô (Three of a Kind)",
  "Sảnh (Straight)",
  "Thùng (Flush)",
  "Cù lũ (Full House)",
  "Tứ quý (Four of a Kind)",
  "Thùng phá sảnh (Straight Flush)"
];

function formatCard(cardId) {
  const id = Number(cardId);
  return `${RANK_LABELS[id % 13]}${SUIT_SYMBOLS[Math.floor(id / 13)]}`;
}

function computeCommitment(chainId, contractAddress, roomId, playerAddress, secret) {
  const abiCoder = hre.ethers.AbiCoder.defaultAbiCoder();
  return hre.ethers.keccak256(
    abiCoder.encode(
      ["uint256", "address", "uint256", "address", "bytes32"],
      [chainId, contractAddress, roomId, playerAddress, secret]
    )
  );
}

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== ALLOWED_LOCAL_CHAIN_ID) {
    throw new Error(
      `Demo CLI chỉ chạy trên PokerSol Local (chainId 31338). Hiện tại: ${network.chainId}`
    );
  }

  const deploymentPath = path.join(__dirname, "..", "frontend", "src", "deployment", "local.json");
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const poker = new hre.ethers.Contract(deployment.address, deployment.abi, hre.ethers.provider);
  const signers = await hre.ethers.getSigners();
  const players = signers.slice(0, 4);
  const labels = ["Người chơi A (Host)", "Người chơi B", "Người chơi C", "Người chơi D"];

  console.log("=================================================================");
  console.log("  DEMO CLI: TEXAS HOLD'EM 4 NGƯỜI (5 LÁ CHUNG + 4 VÒNG CƯỢC)");
  console.log("=================================================================");

  for (let i = 0; i < 4; i++) {
    const info = await poker.getPlayer(players[i].address);
    if (!info.registered) {
      await (await poker.connect(players[i]).register()).wait();
    }
  }

  const balancesBefore = [];
  for (let i = 0; i < 4; i++) {
    balancesBefore.push((await poker.getPlayer(players[i].address)).balance);
  }

  await (await poker.connect(players[0]).createRoom()).wait();
  const roomId = await poker.roomCount();
  for (let i = 1; i < 4; i++) {
    await (await poker.connect(players[i]).joinRoom(roomId)).wait();
  }
  await (await poker.connect(players[0]).startGame(roomId)).wait();

  // Commit & Reveal
  const secrets = [];
  for (let i = 0; i < 4; i++) {
    const sec = "0x" + crypto.randomBytes(32).toString("hex");
    secrets.push(sec);
    const comm = computeCommitment(network.chainId, deployment.address, roomId, players[i].address, sec);
    await (await poker.connect(players[i]).commitSeed(roomId, comm)).wait();
  }
  for (let i = 0; i < 4; i++) {
    await (await poker.connect(players[i]).revealSeed(roomId, secrets[i])).wait();
  }

  // PreFlop: A Raise +20, B Call, C Fold, D Call
  console.log("\n[Pre-Flop] A Tố +20 -> B Theo -> C Bỏ bài -> D Theo");
  await (await poker.connect(players[0]).raise(roomId, 20)).wait();
  await (await poker.connect(players[1]).call(roomId)).wait();
  await (await poker.connect(players[2]).fold(roomId)).wait();
  await (await poker.connect(players[3]).call(roomId)).wait();

  let room = await poker.getRoom(roomId);
  console.log(
    `[Flop — 3 lá chung]: ${room.communityCards.slice(0, 3).map(formatCard).join(" ")} | Pot = ${room.pot}`
  );
  await (await poker.connect(players[0]).check(roomId)).wait();
  await (await poker.connect(players[1]).check(roomId)).wait();
  await (await poker.connect(players[3]).check(roomId)).wait();

  room = await poker.getRoom(roomId);
  console.log(
    `[Turn — 4 lá chung]: ${room.communityCards.slice(0, 4).map(formatCard).join(" ")} | Pot = ${room.pot}`
  );
  await (await poker.connect(players[0]).check(roomId)).wait();
  await (await poker.connect(players[1]).raise(roomId, 30)).wait();
  await (await poker.connect(players[3]).call(roomId)).wait();
  await (await poker.connect(players[0]).call(roomId)).wait();

  room = await poker.getRoom(roomId);
  console.log(
    `[River — 5 lá chung]: ${room.communityCards.map(formatCard).join(" ")} | Pot = ${room.pot}`
  );
  await (await poker.connect(players[0]).check(roomId)).wait();
  await (await poker.connect(players[1]).check(roomId)).wait();
  await (await poker.connect(players[3]).check(roomId)).wait();

  const finalRoom = await poker.getRoom(roomId);
  const seats = await poker.getSeats(roomId);
  console.log("\n=================================================================");
  console.log(`  SHOWDOWN PHÒNG #${roomId} — 5 LÁ CHUNG: ${finalRoom.communityCards.map(formatCard).join(" ")}`);
  console.log("=================================================================");
  for (let i = 0; i < 4; i++) {
    const s = seats[i];
    const bal = (await poker.getPlayer(players[i].address)).balance;
    const hole = s.holeCards.map(formatCard).join(" ");
    const cat = s.folded ? "Đã bỏ bài (Fold)" : CATEGORY_NAMES[Number(s.handCategory)];
    const tag = s.payout > 0n ? " ★ THẮNG" : "";
    console.log(
      `Ghế ${i + 1} | ${labels[i].padEnd(19)} | 2 lá: ${hole.padEnd(7)} | ${cat.padEnd(32)} | ` +
        `Nhận: +${String(s.payout).padStart(3)} | Số dư: ${balancesBefore[i]} -> ${bal}${tag}`
    );
  }
  console.log("=================================================================");
}

main().catch((err) => {
  console.error("Demo CLI thất bại:", err);
  process.exitCode = 1;
});
