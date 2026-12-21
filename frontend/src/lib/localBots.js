import { JsonRpcProvider } from "ethers";
import {
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  EXPECTED_RPC_URL,
  getReadContract,
  getWriteContract,
  normalizePlayer
} from "./pokerContract.js";
import {
  computeCommitment,
  generateSecret,
  loadLocalSecret,
  removeLocalSecret,
  saveLocalSecret
} from "./commitment.js";
import { isSameAddress } from "./cardUtils.js";

const BOT_STORAGE_PREFIX = "poker_local_bots_v1";

function isLocalRpcUrl(url) {
  return typeof url === "string" && (url.includes("127.0.0.1") || url.includes("localhost"));
}

export function isLocalBotSupported() {
  return isLocalRpcUrl(EXPECTED_RPC_URL);
}

function getBotStorageKey(roomId) {
  return [
    BOT_STORAGE_PREFIX,
    String(EXPECTED_CHAIN_ID),
    String(CONTRACT_ADDRESS).toLowerCase(),
    String(roomId)
  ].join(":");
}

export function loadRoomBots(roomId) {
  try {
    const raw = globalThis.localStorage?.getItem(getBotStorageKey(roomId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoomBot(roomId, botAddress) {
  const existing = loadRoomBots(roomId);
  if (!existing.some((a) => isSameAddress(a, botAddress))) {
    existing.push(botAddress);
    try {
      globalThis.localStorage?.setItem(getBotStorageKey(roomId), JSON.stringify(existing));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
  }
  return existing;
}

export function cleanupRoomBotSecrets(roomId) {
  const bots = loadRoomBots(roomId);
  for (const addr of bots) {
    removeLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, roomId, addr);
  }
}

function getLocalProvider() {
  if (!isLocalBotSupported()) {
    throw new Error("Chế độ Bot Local chỉ được phép chạy trên mạng local (127.0.0.1).");
  }
  return new JsonRpcProvider(EXPECTED_RPC_URL, EXPECTED_CHAIN_ID, { staticNetwork: true });
}

/**
 * Tìm một tài khoản Hardhat local đang rảnh (khác ví người dùng, chưa ngồi phòng nào)
 * và thực hiện giao dịch thật: register (nếu chưa) -> joinRoom(roomId).
 */
export async function addOneLocalBotToRoom(roomId, userAccount, occupiedAddresses = []) {
  const rpc = getLocalProvider();
  const accounts = await rpc.send("eth_accounts", []);
  if (!Array.isArray(accounts) || accounts.length < 2) {
    throw new Error("Không lấy được danh sách tài khoản test từ Hardhat local node.");
  }

  const readContract = getReadContract(rpc);

  // Duyệt từ tài khoản #1 trở đi (ưu tiên chừa #0 cho người dùng), tránh ví người dùng và người đã ngồi
  let chosenAddress = null;
  let chosenPlayer = null;
  for (let i = 1; i < accounts.length; i++) {
    const candidate = accounts[i];
    if (userAccount && isSameAddress(candidate, userAccount)) continue;
    if (occupiedAddresses.some((a) => isSameAddress(a, candidate))) continue;

    const p = normalizePlayer(await readContract.getPlayer(candidate));
    if (p.activeRoomId !== 0) continue;
    if (p.registered && p.balance < 10) continue;

    chosenAddress = candidate;
    chosenPlayer = p;
    break;
  }

  if (!chosenAddress) {
    throw new Error("Không còn tài khoản Bot local nào rảnh và đủ điểm (10 điểm) để vào bàn.");
  }

  const botSigner = await rpc.getSigner(chosenAddress);
  const botContract = getWriteContract(botSigner);

  if (!chosenPlayer.registered) {
    const regTx = await botContract.register();
    await regTx.wait();
  }

  const joinTx = await botContract.joinRoom(roomId);
  await joinTx.wait();

  const updatedBots = saveRoomBot(roomId, chosenAddress);
  return { botAddress: chosenAddress, botAddresses: updatedBots };
}

/**
 * Cho toàn bộ Bot trong phòng tạo secret 32-byte và gửi commitSeed thật lên blockchain.
 */
export async function commitLocalBots(roomId, seats, botAddresses) {
  if (!botAddresses || botAddresses.length === 0) return 0;
  const rpc = getLocalProvider();
  let committedNow = 0;

  for (const seat of seats) {
    if (!seat.occupied || seat.hasCommitted) continue;
    if (!botAddresses.some((b) => isSameAddress(b, seat.player))) continue;

    let secret = loadLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, roomId, seat.player);
    if (!secret) {
      secret = generateSecret();
      saveLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, roomId, seat.player, secret);
    }

    const commitment = computeCommitment(
      EXPECTED_CHAIN_ID,
      CONTRACT_ADDRESS,
      roomId,
      seat.player,
      secret
    );

    const botSigner = await rpc.getSigner(seat.player);
    const botContract = getWriteContract(botSigner);
    const tx = await botContract.commitSeed(roomId, commitment);
    await tx.wait();
    committedNow++;
  }

  return committedNow;
}

/**
 * Cho toàn bộ Bot trong phòng công khai secret (revealSeed) thật lên blockchain.
 */
export async function revealLocalBots(roomId, seats, botAddresses) {
  if (!botAddresses || botAddresses.length === 0) return 0;
  const rpc = getLocalProvider();
  let revealedNow = 0;

  for (const seat of seats) {
    if (!seat.occupied || !seat.hasCommitted || seat.hasRevealed) continue;
    if (!botAddresses.some((b) => isSameAddress(b, seat.player))) continue;

    const secret = loadLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, roomId, seat.player);
    if (!secret) continue;

    const botSigner = await rpc.getSigner(seat.player);
    const botContract = getWriteContract(botSigner);
    const tx = await botContract.revealSeed(roomId, secret);
    await tx.wait();
    revealedNow++;
  }

  return revealedNow;
}

/**
 * Cho Bot đang tới lượt thực hiện 1 hành động cược Texas Hold'em thật on-chain (Check / Call / Raise / Fold).
 */
export async function playLocalBotBetTurn(room, seats, botAddresses) {
  const turnSeat = seats[room.currentTurnSeat];
  if (!turnSeat || !turnSeat.occupied || turnSeat.folded || turnSeat.isAllIn) return null;
  if (!botAddresses.some((b) => isSameAddress(b, turnSeat.player))) return null;

  const rpc = getLocalProvider();
  const readContract = getReadContract(rpc);
  const botSigner = await rpc.getSigner(turnSeat.player);
  const botContract = getWriteContract(botSigner);

  const toCall = Math.max(0, room.currentBet - turnSeat.streetBet);
  const maxRaise = Number(await readContract.getMaxRaise(room.id));

  // Đánh giá nhanh sức mạnh 2 lá bài riêng của Bot để chơi tự nhiên
  const r0 = (turnSeat.holeCards[0] % 13) + 2;
  const r1 = (turnSeat.holeCards[1] % 13) + 2;
  const suited = Math.floor(turnSeat.holeCards[0] / 13) === Math.floor(turnSeat.holeCards[1] / 13);
  const isPair = r0 === r1;
  const strongStart = isPair || Math.max(r0, r1) >= 12 || (suited && Math.max(r0, r1) >= 10);

  if (toCall === 0) {
    // Có thể Check hoặc thỉnh thoảng Raise nhẹ +10 / +20
    const wantRaise = maxRaise >= 10 && (strongStart ? Math.random() < 0.45 : Math.random() < 0.18);
    if (wantRaise) {
      const amount = maxRaise >= 20 && isPair ? 20 : 10;
      const tx = await botContract.raise(room.id, amount);
      await tx.wait();
      return { action: "raise", amount, player: turnSeat.player };
    }
    const tx = await botContract.check(room.id);
    await tx.wait();
    return { action: "check", amount: 0, player: turnSeat.player };
  }

  // Đang đối mặt với lệnh tố (toCall > 0)
  if (toCall > 100 && !strongStart) {
    const tx = await botContract.fold(room.id);
    await tx.wait();
    return { action: "fold", amount: 0, player: turnSeat.player };
  }

  if (strongStart && maxRaise >= 10 && room.currentBet <= 20 && Math.random() < 0.25) {
    const tx = await botContract.raise(room.id, 10);
    await tx.wait();
    return { action: "raise", amount: 10, player: turnSeat.player };
  }

  const tx = await botContract.call(room.id);
  await tx.wait();
  return { action: "call", amount: toCall, player: turnSeat.player };
}
