import { Contract, ZeroAddress } from "ethers";
import deployment from "../deployment/local.json";

export const EXPECTED_CHAIN_ID = Number(deployment.chainId);
export const EXPECTED_CHAIN_HEX = "0x" + EXPECTED_CHAIN_ID.toString(16);
export const EXPECTED_RPC_URL = deployment.rpcUrl || "http://127.0.0.1:8546";
export const EXPECTED_NETWORK_NAME = deployment.networkName || "PokerSol Local";
export const CONTRACT_ADDRESS = deployment.address;
export const CONTRACT_ABI = deployment.abi;
export const DEPLOYMENT_INFO = deployment;

export const INITIAL_POINTS = 1000;
export const BET_AMOUNT = 10;
export const MIN_RAISE = 10;

export function getReadContract(provider) {
  return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
}

export function getWriteContract(signer) {
  return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
}

export async function isContractDeployed(provider) {
  if (!provider || !CONTRACT_ADDRESS) return false;
  try {
    const code = await provider.getCode(CONTRACT_ADDRESS);
    return Boolean(code && code !== "0x");
  } catch {
    return false;
  }
}

export function normalizePlayer(raw) {
  return {
    registered: Boolean(raw.registered),
    balance: Number(raw.balance),
    gamesPlayed: Number(raw.gamesPlayed),
    gamesWon: Number(raw.gamesWon),
    activeRoomId: Number(raw.activeRoomId)
  };
}

export function normalizeRoom(raw) {
  const winnerCount = Number(raw.winnerCount);
  const winners = [];
  for (let i = 0; i < winnerCount; i++) {
    const addr = raw.winners[i];
    if (addr && addr !== ZeroAddress) {
      winners.push(addr);
    }
  }
  const communityCards = [];
  for (let i = 0; i < 5; i++) {
    communityCards.push(Number(raw.communityCards[i]));
  }
  return {
    id: Number(raw.id),
    host: raw.host,
    state: Number(raw.state),
    finishReason: Number(raw.finishReason),
    pot: Number(raw.pot),
    totalPot: Number(raw.totalPot),
    currentBet: Number(raw.currentBet),
    deadline: Number(raw.deadline),
    playerCount: Number(raw.playerCount),
    commitCount: Number(raw.commitCount),
    revealCount: Number(raw.revealCount),
    currentTurnSeat: Number(raw.currentTurnSeat),
    revealedBoardCount: Number(raw.revealedBoardCount),
    communityCards,
    winnerCount,
    winners
  };
}

export function normalizeSeats(rawSeats, playerCount) {
  const result = [];
  for (let i = 0; i < 4; i++) {
    const s = rawSeats[i];
    const occupied = i < playerCount && s.player && s.player !== ZeroAddress;
    result.push({
      seatIndex: i,
      occupied,
      player: occupied ? s.player : null,
      commitment: s.commitment,
      hasCommitted: Boolean(s.hasCommitted),
      seed: s.seed,
      hasRevealed: Boolean(s.hasRevealed),
      holeCards: [Number(s.holeCards[0]), Number(s.holeCards[1])],
      streetBet: Number(s.streetBet),
      totalBet: Number(s.totalBet),
      hasActed: Boolean(s.hasActed),
      folded: Boolean(s.folded),
      isAllIn: Boolean(s.isAllIn),
      score: Number(s.score),
      handCategory: Number(s.handCategory),
      payout: Number(s.payout)
    });
  }
  return result;
}
