import { decodeCard } from "../lib/cardUtils.js";

export default function PlayingCard({ cardId, faceDown = false, size = "md", animate = false }) {
  if (faceDown) {
    return (
      <div
        className={`playing-card playing-card-back card-${size}`}
        role="img"
        aria-label="Lá bài úp minh họa (chưa chia bài)"
        title="Minh họa — hợp đồng chỉ chia bài sau khi tất cả người chơi hoàn tất Reveal"
      >
        <img
          src="/assets/card-back.jpg"
          alt=""
          className="card-back-img"
          draggable="false"
        />
      </div>
    );
  }

  const card = decodeCard(cardId);
  const colorClass = card.isRed ? "card-red" : "card-black";

  return (
    <div
      className={`playing-card playing-card-face ${colorClass} card-${size} ${
        animate ? "card-reveal-anim" : ""
      }`}
      role="img"
      aria-label={`Lá bài ${card.rankLabel} ${card.suitName}`}
    >
      <div className="card-inner-frame" aria-hidden="true" />
      <div className="card-corner card-corner-top">
        <span className="card-rank">{card.rankLabel}</span>
        <span className="card-suit-sm">{card.suitSymbol}</span>
      </div>
      <div className="card-center-suit" aria-hidden="true">
        {card.suitSymbol}
      </div>
      <div className="card-corner card-corner-bottom" aria-hidden="true">
        <span className="card-rank">{card.rankLabel}</span>
        <span className="card-suit-sm">{card.suitSymbol}</span>
      </div>
    </div>
  );
}
