import {
  FINISH_REASON,
  GAME_STATE,
  HAND_CATEGORY_LABELS,
  isBettingState,
  isSameAddress,
  shortenAddress
} from "../lib/cardUtils.js";
import PlayingCard from "./PlayingCard.jsx";

export default function PlayerSeat({
  seat,
  room,
  currentAccount,
  botAddresses = [],
  positionClass
}) {
  if (!seat.occupied) {
    return (
      <div className={`player-seat seat-empty ${positionClass}`}>
        <div className="seat-avatar seat-avatar-empty" aria-hidden="true">
          +
        </div>
        <div className="seat-empty-text">
          <strong>Ghế #{seat.seatIndex + 1}</strong>
          <span>Ghế trống</span>
        </div>
      </div>
    );
  }

  const isHost = isSameAddress(seat.player, room.host);
  const isMe = isSameAddress(seat.player, currentAccount);
  const isBot = !isMe && botAddresses.some((b) => isSameAddress(b, seat.player));
  const isBetting = isBettingState(room.state);
  const isTurn = isBetting && room.currentTurnSeat === seat.seatIndex && !seat.folded;
  const isShowdown =
    room.state === GAME_STATE.FINISHED && room.finishReason === FINISH_REASON.SHOWDOWN;
  const isFoldWin =
    room.state === GAME_STATE.FINISHED && room.finishReason === FINISH_REASON.FOLD_WIN;
  const isCancelled = room.state === GAME_STATE.CANCELLED;
  const isWinner =
    room.state === GAME_STATE.FINISHED &&
    room.winners.some((w) => isSameAddress(w, seat.player));

  // Khi nào lật 2 lá bài riêng của ghế này?
  // - Của chính bạn (isMe): lật ngay từ Pre-Flop trở đi để bạn xem bài khi cược!
  // - Của đối thủ: úp trong lúc cược, lật khi Showdown (nếu họ không Fold)!
  const cardsDealt = isBetting || room.state === GAME_STATE.FINISHED;
  const revealHoleCards =
    (isMe && cardsDealt && !seat.folded) || (isShowdown && !seat.folded);
  const showFaceDownCards =
    room.state === GAME_STATE.COMMITTING ||
    room.state === GAME_STATE.REVEALING ||
    (cardsDealt && !revealHoleCards && !seat.folded);

  let statusText = "";
  let statusClass = "seat-status-neutral";

  if (room.state === GAME_STATE.WAITING) {
    statusText = "Sẵn sàng";
    statusClass = "seat-status-ready";
  } else if (room.state === GAME_STATE.COMMITTING) {
    statusText = seat.hasCommitted ? "Đã xác nhận" : "Chờ xác nhận";
    statusClass = seat.hasCommitted ? "seat-status-done" : "seat-status-pending";
  } else if (room.state === GAME_STATE.REVEALING) {
    statusText = seat.hasRevealed ? "Đã mở khóa" : "Chờ mở khóa";
    statusClass = seat.hasRevealed ? "seat-status-done" : "seat-status-pending";
  } else if (isBetting) {
    if (seat.folded) {
      statusText = "Bỏ bài";
      statusClass = "seat-status-lost";
    } else if (seat.isAllIn) {
      statusText = `All-In · ${seat.totalBet}đ`;
      statusClass = "seat-status-winner";
    } else if (isTurn) {
      statusText = "Tới lượt";
      statusClass = "seat-status-turn";
    } else if (seat.streetBet > 0) {
      statusText = `Cược ${seat.streetBet}đ`;
      statusClass = "seat-status-done";
    } else if (seat.hasActed) {
      statusText = "Check";
      statusClass = "seat-status-done";
    } else {
      statusText = `Đã đặt ${seat.totalBet}đ`;
      statusClass = "seat-status-ready";
    }
  } else if (isShowdown || isFoldWin) {
    if (isWinner) {
      statusText = `Thắng +${seat.payout}đ`;
      statusClass = "seat-status-winner";
    } else if (seat.folded) {
      statusText = "Bỏ bài";
      statusClass = "seat-status-lost";
    } else {
      statusText = "Thua";
      statusClass = "seat-status-lost";
    }
  } else if (isCancelled) {
    statusText = seat.payout > 0 ? `Hoàn +${seat.payout}đ` : "0đ";
    statusClass = seat.payout > 0 ? "seat-status-done" : "seat-status-lost";
  }

  return (
    <div
      className={`player-seat seat-occupied ${positionClass} ${isMe ? "seat-is-me" : ""} ${
        isWinner ? "seat-is-winner" : ""
      } ${isTurn ? "seat-is-turn" : ""} ${seat.folded ? "seat-is-folded" : ""}`}
    >
      {isHost && (
        <span className="dealer-button" title="Chủ bàn (Dealer)">
          D
        </span>
      )}

      <div className="seat-header">
        <div className={`seat-avatar seat-color-${seat.seatIndex}`} aria-hidden="true">
          P{seat.seatIndex + 1}
        </div>
        <div className="seat-identity">
          <div className="seat-addr" title={seat.player}>
            {shortenAddress(seat.player)}
          </div>
          <div className="seat-badges">
            {isHost && <span className="mini-badge badge-host">Chủ bàn</span>}
            {isMe && <span className="mini-badge badge-me">Bạn</span>}
            {isBot && <span className="mini-badge badge-bot">Bot</span>}
            {seat.isAllIn && <span className="mini-badge badge-win">All-In</span>}
            {isWinner && <span className="mini-badge badge-win">Thắng</span>}
          </div>
        </div>
      </div>

      <div className={`seat-status ${statusClass}`}>{statusText}</div>

      {showFaceDownCards && (
        <div className="seat-cards-row seat-cards-pair">
          <PlayingCard faceDown size="sm" />
          <PlayingCard faceDown size="sm" />
        </div>
      )}

      {revealHoleCards && (
        <div className="seat-cards-row seat-cards-pair">
          <PlayingCard cardId={seat.holeCards[0]} size="sm" animate />
          <PlayingCard cardId={seat.holeCards[1]} size="sm" animate />
        </div>
      )}

      {isShowdown && !seat.folded && (
        <div className="seat-hand-label">
          <strong>{HAND_CATEGORY_LABELS[seat.handCategory]}</strong>
          <span>Tổng cược: {seat.totalBet}đ</span>
        </div>
      )}
    </div>
  );
}
