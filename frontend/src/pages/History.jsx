import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  getReadContract,
  normalizeRoom,
  normalizeSeats
} from "../lib/pokerContract.js";
import {
  FINISH_REASON,
  FINISH_REASON_LABELS,
  GAME_STATE,
  GAME_STATE_LABELS,
  HAND_CATEGORY_LABELS,
  formatCardLabel,
  isSameAddress,
  shortenAddress
} from "../lib/cardUtils.js";
import { parseContractError } from "../lib/errors.js";

const PAGE_SIZE = 10;

export default function History({ wallet, onOpenRoom }) {
  const { provider, account, isCorrectNetwork, contractDeployed } = wallet;

  const [entries, setEntries] = useState([]);
  const [totalRooms, setTotalRooms] = useState(0);
  const [scanLimit, setScanLimit] = useState(PAGE_SIZE);
  const [onlyMine, setOnlyMine] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const seqRef = useRef(0);

  const canReadChain = Boolean(provider && contractDeployed && (!account || isCorrectNetwork));

  const loadHistory = useCallback(
    async (countToScan = scanLimit) => {
      if (!canReadChain) {
        setEntries([]);
        setTotalRooms(0);
        return;
      }

      const seq = ++seqRef.current;
      setIsLoading(true);
      try {
        const contract = getReadContract(provider);
        const total = Number(await contract.roomCount());
        if (seq !== seqRef.current) return;

        setTotalRooms(total);
        if (total === 0) {
          setEntries([]);
          setError("");
          return;
        }

        const target = Math.min(total, countToScan);
        const startOffset = Math.max(0, total - target);
        const roomsBatch = [];
        let cursor = startOffset;
        while (cursor < total) {
          const limit = Math.min(20, total - cursor);
          const batch = await contract.getRooms(cursor, limit);
          for (const raw of batch) {
            roomsBatch.push(normalizeRoom(raw));
          }
          cursor += limit;
        }

        const completedRooms = roomsBatch
          .filter(
            (r) => r.state === GAME_STATE.FINISHED || r.state === GAME_STATE.CANCELLED
          )
          .reverse();

        const enriched = await Promise.all(
          completedRooms.map(async (room) => {
            const rawSeats = await contract.getSeats(room.id);
            return {
              room,
              seats: normalizeSeats(rawSeats, room.playerCount).filter((s) => s.occupied)
            };
          })
        );

        if (seq !== seqRef.current) return;
        setEntries(enriched);
        setError("");
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(parseContractError(err));
      } finally {
        if (seq === seqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [canReadChain, provider, scanLimit]
  );

  useEffect(() => {
    loadHistory(scanLimit);
  }, [loadHistory, scanLimit]);

  const visibleEntries = onlyMine && account
    ? entries.filter((e) => e.seats.some((s) => isSameAddress(s.player, account)))
    : entries;

  return (
    <section className="page-container">
      <div className="history-header">
        <div>
          <h1>Lịch sử ván đấu</h1>
          <p className="hero-subtitle">
            Hợp đồng <code>{shortenAddress(CONTRACT_ADDRESS)}</code>
          </p>
        </div>

        <div className="history-controls">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
              disabled={!account}
            />
            Chỉ hiện ván của ví tôi
          </label>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => loadHistory(scanLimit)}
            disabled={isLoading || !canReadChain}
          >
            {isLoading ? "Đang tải..." : "Làm mới"}
          </button>
        </div>
      </div>

      {!canReadChain && (
        <div className="alert-card alert-warn">
          Hãy chạy Hardhat Local node (Chain ID {EXPECTED_CHAIN_ID}) hoặc kết nối MetaMask đúng mạng để đọc lịch
          sử on-chain.
        </div>
      )}

      {error && (
        <div className="alert-card alert-error" role="alert">
          {error}
        </div>
      )}

      {canReadChain && (
        <>
          {visibleEntries.length === 0 ? (
            <div className="empty-state">
              Chưa có phòng nào đã kết thúc hoặc bị hủy khớp với bộ lọc.
            </div>
          ) : (
            <div className="history-list">
              {visibleEntries.map(({ room, seats }) => {
                const isShowdown =
                  room.state === GAME_STATE.FINISHED &&
                  room.finishReason === FINISH_REASON.SHOWDOWN;
                return (
                  <article key={room.id} className="history-card">
                    <div className="history-card-top">
                      <div>
                        <strong>Phòng #{room.id}</strong> • Host:{" "}
                        <code title={room.host}>{shortenAddress(room.host)}</code> • Pot:{" "}
                        <strong>{room.totalPot} điểm</strong>
                      </div>
                      <div className="history-card-right">
                        <span
                          className={`state-badge ${
                            isShowdown ? "badge-finished" : "badge-cancelled"
                          }`}
                        >
                          {GAME_STATE_LABELS[room.state]}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenRoom(room.id)}
                        >
                          Xem bàn
                        </button>
                      </div>
                    </div>

                    <div className="history-reason">
                      {FINISH_REASON_LABELS[room.finishReason]}
                      {isShowdown && (
                        <>
                          {" "}• <strong>5 lá chung:</strong>{" "}
                          <code>{room.communityCards.map(formatCardLabel).join(" ")}</code>
                        </>
                      )}
                    </div>

                    <div className="history-seats">
                      {seats.map((seat) => {
                        const isWin =
                          room.state === GAME_STATE.FINISHED &&
                          room.winners.some((w) => isSameAddress(w, seat.player));
                        return (
                          <div
                            key={seat.seatIndex}
                            className={`history-seat-row ${isWin ? "history-seat-win" : ""}`}
                          >
                            <span title={seat.player}>
                              Ghế {seat.seatIndex + 1}: {shortenAddress(seat.player)}
                              {isSameAddress(seat.player, account) && (
                                <span className="mini-badge badge-me">Bạn</span>
                              )}
                              {isWin && <span className="mini-badge badge-win">Thắng</span>}
                            </span>

                            {isShowdown ? (
                              seat.folded ? (
                                <span className="history-cards-text muted">Bỏ bài</span>
                              ) : (
                                <span className="history-cards-text">
                                  {seat.holeCards.map(formatCardLabel).join(" ")} ·{" "}
                                  {HAND_CATEGORY_LABELS[seat.handCategory]}
                                </span>
                              )
                            ) : (
                              <span className="history-cards-text muted">
                                {room.finishReason === FINISH_REASON.FOLD_WIN
                                  ? seat.folded
                                    ? "Bỏ bài"
                                    : "Thắng"
                                  : "Đã hoàn điểm"}
                              </span>
                            )}

                            <strong>+{seat.payout} điểm</strong>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {scanLimit < totalRooms && (
            <div className="load-more-row">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={isLoading}
                onClick={() => setScanLimit((prev) => prev + PAGE_SIZE)}
              >
                Quét thêm lịch sử ({Math.min(scanLimit, totalRooms)}/{totalRooms} phòng)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
