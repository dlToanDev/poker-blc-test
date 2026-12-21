import {
  FINISH_REASON_LABELS,
  GAME_STATE,
  GAME_STATE_LABELS,
  formatCountdown,
  isBettingState
} from "../lib/cardUtils.js";
import PlayerSeat from "./PlayerSeat.jsx";
import PlayingCard from "./PlayingCard.jsx";

const SEAT_POSITIONS = ["seat-pos-bottom", "seat-pos-left", "seat-pos-top", "seat-pos-right"];

const FLOW_STEPS = [
  { id: "wait", num: "01", label: "Phòng chờ", match: [GAME_STATE.WAITING] },
  { id: "cr", num: "02", label: "Xác thực", match: [GAME_STATE.COMMITTING, GAME_STATE.REVEALING] },
  { id: "preflop", num: "03", label: "Pre-Flop", match: [GAME_STATE.PREFLOP] },
  { id: "flop", num: "04", label: "Flop", match: [GAME_STATE.FLOP] },
  { id: "turn", num: "05", label: "Turn", match: [GAME_STATE.TURN] },
  { id: "river", num: "06", label: "River", match: [GAME_STATE.RIVER] },
  { id: "done", num: "07", label: "So bài", match: [GAME_STATE.FINISHED] }
];

export default function PokerTable({
  room,
  seats,
  currentAccount,
  botAddresses = [],
  secondsLeft,
  isExpired
}) {
  const displayPot = room.pot > 0 ? room.pot : room.totalPot;
  const isBetting = isBettingState(room.state);
  const isActivePhase =
    room.state === GAME_STATE.WAITING ||
    room.state === GAME_STATE.COMMITTING ||
    room.state === GAME_STATE.REVEALING ||
    isBetting;

  const showBoardArea = isBetting || room.state === GAME_STATE.FINISHED;

  const activeStepIndex =
    room.state === GAME_STATE.CANCELLED
      ? -1
      : FLOW_STEPS.findIndex((s) => s.match.includes(room.state));

  return (
    <div className="poker-table-stage">
      {/* Thanh tiến trình Texas Hold'em */}
      <div className="phase-stepper" aria-label="Tiến trình ván đấu Texas Hold'em">
        {FLOW_STEPS.map((step, idx) => {
          const isCurrent = idx === activeStepIndex;
          const isDone = activeStepIndex > idx;
          return (
            <div
              key={step.id}
              className={`phase-step ${isCurrent ? "current" : ""} ${isDone ? "done" : ""}`}
            >
              <span className="phase-step-num">{isDone ? "✓" : step.num}</span>
              <span className="phase-step-label">{step.label}</span>
            </div>
          );
        })}
        {room.state === GAME_STATE.CANCELLED && (
          <div className="phase-step cancelled">
            <span className="phase-step-num">✕</span>
            <span className="phase-step-label">Đã hủy / Timeout</span>
          </div>
        )}
      </div>

      <div className="poker-table-outer">
        <div className="poker-table-rail">
          <div className="poker-table-felt">
            <div className="felt-betting-ring" aria-hidden="true" />
            <div className="table-center-hub">
              <div className="hub-top-meta">
                <span className="hub-room-tag">POKERSOL • BÀN #{room.id}</span>
                <span className="hub-state-pill">{GAME_STATE_LABELS[room.state]}</span>
              </div>

              {/* 5 lá bài chung ở giữa bàn (Flop 3 -> Turn 4 -> River 5) */}
              {showBoardArea && (
                <div className="community-board" aria-label="5 lá bài chung giữa bàn">
                  {[0, 1, 2, 3, 4].map((idx) => {
                    const isRevealed = idx < room.revealedBoardCount;
                    return isRevealed ? (
                      <PlayingCard
                        key={`board-${idx}-${room.communityCards[idx]}`}
                        cardId={room.communityCards[idx]}
                        size="md"
                        animate
                      />
                    ) : (
                      <PlayingCard key={`board-hidden-${idx}`} faceDown size="md" />
                    );
                  })}
                </div>
              )}

              <div className="hub-pot-row">
                <div className="hub-pot-chip">
                  <svg
                    className="pot-chips-svg"
                    viewBox="0 0 28 24"
                    width="22"
                    height="18"
                    aria-hidden="true"
                  >
                    <ellipse cx="14" cy="18" rx="11" ry="4" fill="#855814" stroke="#f5d576" strokeWidth="1.2" />
                    <ellipse cx="14" cy="13" rx="11" ry="4" fill="#b47c22" stroke="#f5d576" strokeWidth="1.2" />
                    <ellipse cx="14" cy="8" rx="11" ry="4" fill="#e5b94c" stroke="#fff3c4" strokeWidth="1.2" />
                  </svg>
                  <span>POT</span>
                  <strong>{displayPot} điểm</strong>
                </div>

                {isBetting && room.currentBet > 0 && (
                  <div className="hub-bet-pill">
                    Cược hiện tại: <strong>{room.currentBet}đ</strong>
                  </div>
                )}
              </div>

              <div className="hub-meta-row">
                <span>Ghế: {room.playerCount}/4</span>
                {room.state === GAME_STATE.COMMITTING && (
                  <span>
                    Commit: {room.commitCount}/{room.playerCount}
                  </span>
                )}
                {room.state === GAME_STATE.REVEALING && (
                  <span>
                    Reveal: {room.revealCount}/{room.playerCount}
                  </span>
                )}
                {isActivePhase && (
                  <span className={`hub-countdown ${isExpired ? "expired" : ""}`}>
                    {isExpired ? "⏰ Hết giờ" : `⏱ ${formatCountdown(secondsLeft)}`}
                  </span>
                )}
              </div>

              {(room.state === GAME_STATE.FINISHED || room.state === GAME_STATE.CANCELLED) && (
                <p className="hub-finish-reason">{FINISH_REASON_LABELS[room.finishReason]}</p>
              )}
            </div>
          </div>
        </div>

        <div className="table-seats-layer">
          {seats.map((seat) => (
            <PlayerSeat
              key={seat.seatIndex}
              seat={seat}
              room={room}
              currentAccount={currentAccount}
              botAddresses={botAddresses}
              positionClass={SEAT_POSITIONS[seat.seatIndex]}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
