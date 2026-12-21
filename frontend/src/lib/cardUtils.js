export const RANK_LABELS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const SUIT_SYMBOLS = ["♠", "♥", "♦", "♣"];
export const SUIT_NAMES = ["Bích", "Cơ", "Rô", "Tép"];

export const GAME_STATE = {
  WAITING: 0,
  COMMITTING: 1,
  REVEALING: 2,
  PREFLOP: 3,
  FLOP: 4,
  TURN: 5,
  RIVER: 6,
  FINISHED: 7,
  CANCELLED: 8
};

export const FINISH_REASON = {
  NONE: 0,
  SHOWDOWN: 1,
  FOLD_WIN: 2,
  HOST_CANCELLED: 3,
  WAITING_TIMEOUT: 4,
  COMMIT_TIMEOUT: 5,
  REVEAL_TIMEOUT: 6
};

export const GAME_STATE_LABELS = {
  0: "Đang chờ",
  1: "Xác thực",
  2: "Chia bài",
  3: "Pre-Flop",
  4: "Flop",
  5: "Turn",
  6: "River",
  7: "Hoàn tất",
  8: "Đã hủy"
};

export const FINISH_REASON_LABELS = {
  0: "Đang diễn ra",
  1: "So bài thắng",
  2: "Đối thủ bỏ bài",
  3: "Chủ bàn hủy",
  4: "Hết giờ chờ",
  5: "Hết giờ xác thực",
  6: "Hết giờ chia bài"
};

export const HAND_CATEGORY_LABELS = {
  0: "Mậu thầu",
  1: "Một đôi",
  2: "Hai đôi",
  3: "Sám cô",
  4: "Sảnh",
  5: "Thùng",
  6: "Cù lũ",
  7: "Tứ quý",
  8: "Thùng phá sảnh"
};

export function isBettingState(state) {
  return (
    state === GAME_STATE.PREFLOP ||
    state === GAME_STATE.FLOP ||
    state === GAME_STATE.TURN ||
    state === GAME_STATE.RIVER
  );
}

export function decodeCard(cardId) {
  const id = Number(cardId);
  if (!Number.isInteger(id) || id < 0 || id > 51) {
    throw new Error(`Mã lá bài không hợp lệ: ${cardId}`);
  }
  const rankIndex = id % 13;
  const suit = Math.floor(id / 13);
  return {
    id,
    rank: rankIndex + 2,
    rankLabel: RANK_LABELS[rankIndex],
    suit,
    suitSymbol: SUIT_SYMBOLS[suit],
    suitName: SUIT_NAMES[suit],
    isRed: suit === 1 || suit === 2
  };
}

export function formatCardLabel(cardId) {
  const card = decodeCard(cardId);
  return `${card.rankLabel}${card.suitSymbol}`;
}

export function shortenAddress(address) {
  if (!address || typeof address !== "string") return "";
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatCountdown(secondsRemaining) {
  const safe = Math.max(0, Math.floor(Number(secondsRemaining) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function isSameAddress(a, b) {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}
