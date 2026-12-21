import {
  GAME_STATE,
  GAME_STATE_LABELS,
  isBettingState,
  shortenAddress
} from "../lib/cardUtils.js";
import { BET_AMOUNT } from "../lib/pokerContract.js";

export default function RoomCard({
  room,
  canJoin,
  isMyActiveRoom,
  isBusy,
  onJoin,
  onOpen
}) {
  const isWaiting = room.state === GAME_STATE.WAITING;
  const isFull = room.playerCount >= 4;
  const displayPot = room.pot > 0 ? room.pot : room.totalPot;

  const badgeClass =
    room.state === GAME_STATE.WAITING
      ? "badge-waiting"
      : room.state === GAME_STATE.COMMITTING ||
          room.state === GAME_STATE.REVEALING ||
          isBettingState(room.state)
        ? "badge-playing"
        : room.state === GAME_STATE.FINISHED
          ? "badge-finished"
          : "badge-cancelled";

  return (
    <article className={`room-card ${isMyActiveRoom ? "room-card-active" : ""}`}>
      <div className="room-card-felt">
        <div className="room-card-top">
          <div className="room-id">
            <span>Bàn #{room.id}</span>
            {isMyActiveRoom && <span className="pill-you">Đang ngồi</span>}
          </div>
          <span className={`state-badge ${badgeClass}`}>
            {GAME_STATE_LABELS[room.state] || "Không rõ"}
          </span>
        </div>

        <div className="room-seat-visual" aria-label={`${room.playerCount} trên 4 ghế đã có người`}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`mini-seat-dot ${idx < room.playerCount ? "filled" : "open"}`}
              title={idx < room.playerCount ? `Ghế #${idx + 1} đã có người` : `Ghế #${idx + 1} trống`}
            >
              {idx < room.playerCount ? `P${idx + 1}` : "+"}
            </span>
          ))}
        </div>
      </div>

      <div className="room-card-body">
        <dl className="room-meta">
          <div>
            <dt>Chủ bàn</dt>
            <dd className="mono-text" title={room.host}>
              {shortenAddress(room.host)}
            </dd>
          </div>
          <div>
            <dt>Pot hiện tại</dt>
            <dd className="gold-text">{displayPot} điểm</dd>
          </div>
          <div>
            <dt>Ghế ngồi</dt>
            <dd>{room.playerCount} / 4 người</dd>
          </div>
          <div>
            <dt>Phí vào bàn</dt>
            <dd>{BET_AMOUNT} điểm</dd>
          </div>
        </dl>

        <div className="room-card-actions">
          {isMyActiveRoom ? (
            <button
              type="button"
              className="btn btn-gold btn-full"
              onClick={() => onOpen(room.id)}
            >
              Vào lại bàn chơi →
            </button>
          ) : isWaiting && !isFull && canJoin ? (
            <>
              <button
                type="button"
                className="btn btn-gold"
                disabled={isBusy}
                onClick={() => onJoin(room.id)}
              >
                Vào bàn
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onOpen(room.id)}
              >
                Xem
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-full"
              onClick={() => onOpen(room.id)}
            >
              {isWaiting && isFull ? "Bàn đã đầy" : "Xem bàn"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
