import { useCallback, useEffect, useRef, useState } from "react";
import {
  BET_AMOUNT,
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  EXPECTED_RPC_URL,
  INITIAL_POINTS,
  getReadContract,
  getWriteContract,
  normalizeRoom
} from "../lib/pokerContract.js";
import { GAME_STATE, shortenAddress } from "../lib/cardUtils.js";
import { parseContractError } from "../lib/errors.js";
import RoomCard from "../components/RoomCard.jsx";
import TxStatus from "../components/TxStatus.jsx";

const PAGE_SIZE = 12;

const HAND_RANKINGS = [
  { level: 8, name: "Thùng phá sảnh", cards: ["10♠", "J♠", "Q♠", "K♠", "A♠"], red: [false, false, false, false, false] },
  { level: 7, name: "Tứ quý", cards: ["A♠", "A♥", "A♦", "A♣", "K♠"], red: [false, true, true, false, false] },
  { level: 6, name: "Cù lũ", cards: ["K♠", "K♥", "K♦", "Q♠", "Q♥"], red: [false, true, true, false, true] },
  { level: 5, name: "Thùng", cards: ["A♥", "J♥", "9♥", "6♥", "2♥"], red: [true, true, true, true, true] },
  { level: 4, name: "Sảnh", cards: ["6♠", "7♥", "8♦", "9♣", "10♠"], red: [false, true, true, false, false] },
  { level: 3, name: "Sám cô", cards: ["Q♠", "Q♥", "Q♦", "A♣", "9♠"], red: [false, true, true, false, false] },
  { level: 2, name: "Hai đôi", cards: ["J♠", "J♥", "8♦", "8♣", "A♠"], red: [false, true, true, false, false] },
  { level: 1, name: "Một đôi", cards: ["10♠", "10♥", "A♦", "K♣", "7♠"], red: [false, true, true, false, false] },
  { level: 0, name: "Mậu thầu", cards: ["A♠", "K♥", "9♦", "6♣", "2♠"], red: [false, true, true, false, false] }
];

export default function Lobby({ wallet, onOpenRoom }) {
  const {
    hasMetaMask,
    provider,
    account,
    isCorrectNetwork,
    contractDeployed,
    player,
    connect,
    switchToLocalNetwork,
    refreshPlayer,
    getSigner
  } = wallet;

  const [rooms, setRooms] = useState([]);
  const [totalRooms, setTotalRooms] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [listError, setListError] = useState("");
  const [filter, setFilter] = useState("all");
  const [quickJoinId, setQuickJoinId] = useState("");
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [txState, setTxState] = useState({ status: "idle" });

  const reqSeqRef = useRef(0);
  const isTxBusy = txState.status === "signing" || txState.status === "pending";

  useEffect(() => {
    setTxState({ status: "idle" });
  }, [account, wallet.chainId]);

  const canReadChain = Boolean(provider && contractDeployed && (!account || isCorrectNetwork));
  const canInteract = Boolean(account && isCorrectNetwork && contractDeployed);
  const canCreateOrJoin = Boolean(
    canInteract &&
      player.registered &&
      player.activeRoomId === 0 &&
      player.balance >= BET_AMOUNT
  );

  const loadRooms = useCallback(
    async (countToFetch = PAGE_SIZE) => {
      if (!canReadChain) {
        setRooms([]);
        setTotalRooms(0);
        setLoadedCount(0);
        setListError("");
        return;
      }

      const seq = ++reqSeqRef.current;
      setIsLoadingRooms(true);
      try {
        const contract = getReadContract(provider);
        const total = Number(await contract.roomCount());
        if (seq !== reqSeqRef.current) return;

        setTotalRooms(total);
        if (total === 0) {
          setRooms([]);
          setLoadedCount(0);
          setListError("");
          return;
        }

        const target = Math.min(total, countToFetch);
        const startOffset = Math.max(0, total - target);
        const collected = [];
        let cursor = startOffset;
        while (cursor < total) {
          const limit = Math.min(20, total - cursor);
          const batch = await contract.getRooms(cursor, limit);
          for (const raw of batch) {
            collected.push(normalizeRoom(raw));
          }
          cursor += limit;
        }

        if (seq !== reqSeqRef.current) return;
        collected.reverse();
        setRooms(collected);
        setLoadedCount(collected.length);
        setListError("");
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setListError(parseContractError(err));
      } finally {
        if (seq === reqSeqRef.current) {
          setIsLoadingRooms(false);
        }
      }
    },
    [canReadChain, provider]
  );

  useEffect(() => {
    loadRooms(Math.max(PAGE_SIZE, loadedCount || PAGE_SIZE));
    if (!canReadChain) return undefined;

    const timer = setInterval(() => {
      loadRooms(Math.max(PAGE_SIZE, loadedCount || PAGE_SIZE));
    }, 3500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canReadChain, account]);

  const runTx = async (label, actionFn, onSuccess) => {
    setTxState({ status: "signing", label });
    try {
      const signer = await getSigner();
      const contract = getWriteContract(signer);
      const tx = await actionFn(contract);
      setTxState({ status: "pending", label, hash: tx.hash });
      await tx.wait();
      setTxState({ status: "success", label, hash: tx.hash });
      await refreshPlayer();
      await loadRooms(Math.max(PAGE_SIZE, loadedCount || PAGE_SIZE));
      if (onSuccess) await onSuccess(contract);
    } catch (err) {
      setTxState({
        status: "error",
        label,
        error: parseContractError(err)
      });
    }
  };

  const handleRegister = () =>
    runTx("Đăng ký tài khoản mới (+1.000 điểm mô phỏng)", (c) => c.register());

  const handleCreateRoom = () =>
    runTx(
      `Mở bàn Poker mới (khóa ${BET_AMOUNT} điểm)`,
      (c) => c.createRoom(),
      async (c) => {
        const p = await c.getPlayer(account);
        const rid = Number(p.activeRoomId);
        if (rid > 0) onOpenRoom(rid);
      }
    );

  const handleJoinRoom = (roomId) =>
    runTx(
      `Vào Bàn #${roomId} (khóa ${BET_AMOUNT} điểm)`,
      (c) => c.joinRoom(roomId),
      async () => {
        onOpenRoom(roomId);
      }
    );

  const handleQuickJoinSubmit = (e) => {
    e.preventDefault();
    const parsed = Number(quickJoinId.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setTxState({
        status: "error",
        label: "Vào bàn nhanh theo ID",
        error: "Vui lòng nhập ID bàn là số nguyên dương (ví dụ: 1)."
      });
      return;
    }
    handleJoinRoom(parsed);
  };

  const handleCopyContract = async () => {
    try {
      await navigator.clipboard.writeText(CONTRACT_ADDRESS);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Bỏ qua nếu không có quyền clipboard
    }
  };

  const filteredRooms = rooms.filter((r) => {
    if (filter === "waiting") return r.state === GAME_STATE.WAITING;
    if (filter === "playing") {
      return (
        r.state === GAME_STATE.COMMITTING ||
        r.state === GAME_STATE.REVEALING ||
        r.state === GAME_STATE.PREFLOP ||
        r.state === GAME_STATE.FLOP ||
        r.state === GAME_STATE.TURN ||
        r.state === GAME_STATE.RIVER
      );
    }
    if (filter === "ended") {
      return r.state === GAME_STATE.FINISHED || r.state === GAME_STATE.CANCELLED;
    }
    return true;
  });

  const openTablesCount = rooms.filter((r) => r.state === GAME_STATE.WAITING).length;
  const winRate =
    player.gamesPlayed > 0 ? Math.round((player.gamesWon / player.gamesPlayed) * 100) : 0;

  return (
    <section className="page-container">
      {/* Cinematic Web3 Poker Hero with Ambient Loop Video */}
      <div className="cinema-hero">
        <video
          className="cinema-hero-media"
          src="/assets/hero-ambient.mp4"
          poster="/assets/hero-poker-table.jpg"
          autoPlay
          loop
          muted
          playsInline
        />
        <div className="cinema-hero-scrim" aria-hidden="true" />

        <div className="cinema-hero-content">
          <div className="protocol-eyebrow">
            <span className="live-pulse" aria-hidden="true" />
            ON-CHAIN POKER • CHAIN #{EXPECTED_CHAIN_ID}
          </div>

          <h1 className="cinema-hero-title">Bàn Poker Phi Tập Trung</h1>
          <p className="cinema-hero-lead">
            Chơi trực tiếp qua ví MetaMask. 2–4 người mỗi bàn, chia bài minh bạch và tự động trả
            thưởng ngay trên blockchain.
          </p>

          <div className="cinema-hero-actions">
            {!account ? (
              <button type="button" className="btn btn-gold btn-lg" onClick={connect}>
                Kết nối ví
              </button>
            ) : !isCorrectNetwork ? (
              <button
                type="button"
                className="btn btn-warning btn-lg"
                onClick={switchToLocalNetwork}
              >
                Chuyển mạng Local
              </button>
            ) : !player.registered ? (
              <button
                type="button"
                className="btn btn-gold btn-lg"
                disabled={isTxBusy || !contractDeployed}
                onClick={handleRegister}
              >
                Nhận {INITIAL_POINTS.toLocaleString("vi-VN")} điểm
              </button>
            ) : player.activeRoomId > 0 ? (
              <button
                type="button"
                className="btn btn-gold btn-lg"
                onClick={() => onOpenRoom(player.activeRoomId)}
              >
                Vào Bàn #{player.activeRoomId} →
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-gold btn-lg"
                disabled={!canCreateOrJoin || isTxBusy}
                onClick={handleCreateRoom}
              >
                + Tạo bàn mới
              </button>
            )}

            <form className="quick-join-form hero-quick-join" onSubmit={handleQuickJoinSubmit}>
              <label htmlFor="quick-room-id" className="sr-only">
                Nhập ID bàn
              </label>
              <input
                id="quick-room-id"
                type="number"
                min="1"
                placeholder="Nhập ID bàn..."
                value={quickJoinId}
                onChange={(e) => setQuickJoinId(e.target.value)}
                disabled={!canCreateOrJoin || isTxBusy}
              />
              <button
                type="submit"
                className="btn btn-glass"
                disabled={!canCreateOrJoin || isTxBusy || !quickJoinId.trim()}
              >
                Vào nhanh
              </button>
            </form>
          </div>

          <div className="telemetry-strip">
            <div className="telemetry-item">
              <span>Hợp đồng</span>
              <button
                type="button"
                className="telemetry-copy"
                onClick={handleCopyContract}
                title={CONTRACT_ADDRESS}
              >
                <code>{shortenAddress(CONTRACT_ADDRESS)}</code>
                <span>{copiedAddr ? "✓" : "Copy"}</span>
              </button>
            </div>
            <div className="telemetry-item">
              <span>Mức cược</span>
              <strong>{BET_AMOUNT} điểm</strong>
            </div>
            <div className="telemetry-item">
              <span>Bàn đang mở</span>
              <strong>{openTablesCount}</strong>
            </div>
            <div className="telemetry-item">
              <span>Tổng ván</span>
              <strong>{totalRooms}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Status alerts */}
      {!hasMetaMask && (
        <div className="alert-card alert-warn">
          <strong>Chưa phát hiện ví MetaMask.</strong> Cài tiện ích MetaMask để ký giao dịch trên
          mạng Hardhat Local. Ứng dụng không bao giờ yêu cầu nhập seed phrase hay private key.
        </div>
      )}

      {account && !isCorrectNetwork && (
        <div className="alert-card alert-warn">
          <div>
            <strong>Ví đang ở sai mạng.</strong> Chuyển sang <code>PokerSol Local</code> (Chain ID{" "}
            <code>{EXPECTED_CHAIN_ID}</code>, RPC <code>{EXPECTED_RPC_URL}</code>) để tương tác với
            hợp đồng.
          </div>
          <button type="button" className="btn btn-warning btn-sm" onClick={switchToLocalNetwork}>
            Chuyển mạng ngay
          </button>
        </div>
      )}

      {account && isCorrectNetwork && !contractDeployed && (
        <div className="alert-card alert-warn">
          <div>
            <strong>Chưa tìm thấy Smart Contract tại </strong>
            <code>{CONTRACT_ADDRESS}</code>. Hãy chắc chắn bạn đã chạy <code>npm run node</code> và{" "}
            <code>npm run deploy:local</code> trên máy local.
          </div>
        </div>
      )}

      {account && isCorrectNetwork && contractDeployed && !wallet.hasGasEth && (
        <div className="alert-card alert-warn">
          <div>
            <strong>Ví <code>{shortenAddress(account)}</code> hiện có 0 ETH test trên Hardhat Local.</strong>{" "}
            Bạn cần import một tài khoản thử nghiệm (ví dụ Account #0 <code>0xf39F...2266</code>) từ
            cửa sổ <code>npm run node</code> vào MetaMask để có ETH test trả phí gas mô phỏng.
          </div>
        </div>
      )}

      {wallet.walletError && (
        <div className="alert-card alert-error" role="alert">
          {wallet.walletError}
        </div>
      )}

      <TxStatus txState={txState} onDismiss={() => setTxState({ status: "idle" })} />

      {/* Main Two-Column Lobby Workspace */}
      <div className="lobby-workspace">
        {/* Left: Live Tables */}
        <div className="lobby-main-col">
          <div className="section-bar">
            <div>
              <h2>Danh sách bàn</h2>
            </div>

            <div className="toolbar-filters">
              <div className="filter-group" role="tablist" aria-label="Lọc danh sách bàn">
                {[
                  { id: "all", label: "Tất cả" },
                  { id: "waiting", label: "Đang chờ" },
                  { id: "playing", label: "Đang đấu" },
                  { id: "ended", label: "Đã xong" }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === item.id}
                    className={`filter-btn ${filter === item.id ? "active" : ""}`}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => loadRooms(Math.max(PAGE_SIZE, loadedCount || PAGE_SIZE))}
                disabled={isLoadingRooms || !canReadChain}
              >
                {isLoadingRooms ? "Đang tải..." : "Làm mới"}
              </button>
            </div>
          </div>

          {listError && (
            <div className="alert-card alert-error" role="alert">
              {listError}
            </div>
          )}

          {filteredRooms.length === 0 ? (
            <div className="featured-empty-card">
              <div className="featured-empty-visual">
                <img
                  src="/assets/poker-chips-feature.jpg"
                  alt="Thùng phá sảnh Át K Q Bích và chip Poker trên bàn nỉ xanh"
                />
                <div className="featured-empty-badge">2–4 NGƯỜI / BÀN</div>
              </div>

              <div className="featured-empty-body">
                <h3>
                  {!canReadChain
                    ? "Khởi động bàn chơi trên Hardhat Local"
                    : totalRooms === 0
                      ? "Chưa có bàn nào — Mở bàn đầu tiên ngay!"
                      : "Không có bàn nào khớp bộ lọc hiện tại"}
                </h3>
                <p>
                  {!canReadChain
                    ? `Kết nối ví MetaMask tới PokerSol Local (Chain ID ${EXPECTED_CHAIN_ID}) để đăng ký nhận 1.000 điểm mô phỏng và chơi trực tiếp trên Smart Contract.`
                    : "Mỗi bàn cho phép từ 2 đến 4 người tham gia với mức cược 10 điểm. Chủ bàn có thể bắt đầu ngay khi có ít nhất 2 người ngồi."}
                </p>

                <ol className="quickstart-steps">
                  <li>
                    <strong>Bước 1:</strong> Kết nối MetaMask (mạng <code>PokerSol Local {EXPECTED_CHAIN_ID}</code>)
                  </li>
                  <li>
                    <strong>Bước 2:</strong> Bấm <em>Đăng ký</em> để nhận <strong>1.000 điểm ảo</strong>
                  </li>
                  <li>
                    <strong>Bước 3:</strong> Mở bàn mới, chia sẻ ID cho 1–3 ví khác và bắt đầu Commit–Reveal
                  </li>
                </ol>

                <div className="featured-empty-cta">
                  {canCreateOrJoin ? (
                    <button
                      type="button"
                      className="btn btn-gold"
                      disabled={isTxBusy}
                      onClick={handleCreateRoom}
                    >
                      + Mở Bàn #1 ngay ({BET_AMOUNT} điểm)
                    </button>
                  ) : !account ? (
                    <button type="button" className="btn btn-gold" onClick={connect}>
                      Kết nối MetaMask
                    </button>
                  ) : canInteract && !player.registered ? (
                    <button
                      type="button"
                      className="btn btn-gold"
                      disabled={isTxBusy}
                      onClick={handleRegister}
                    >
                      Đăng ký nhận 1.000 điểm
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="rooms-grid">
                {filteredRooms.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    canJoin={canCreateOrJoin}
                    isMyActiveRoom={player.activeRoomId === room.id}
                    isBusy={isTxBusy}
                    onJoin={handleJoinRoom}
                    onOpen={onOpenRoom}
                  />
                ))}
              </div>

              {loadedCount < totalRooms && (
                <div className="load-more-row">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={isLoadingRooms}
                    onClick={() => loadRooms(loadedCount + PAGE_SIZE)}
                  >
                    Tải thêm bàn ({loadedCount}/{totalRooms})
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Sidebar: Web3 Player Passport + 3-Card Hand Ranking + Commit-Reveal Guide */}
        <aside className="lobby-side-col">
          {/* Web3 Player Passport */}
          <div className="side-card passport-card">
            <div className="side-card-header">
              <h3>Tài khoản</h3>
              <span className={`mini-status ${account ? "online" : ""}`}>
                {account ? "Trực tuyến" : "Chưa kết nối"}
              </span>
            </div>

            {!account ? (
              <div className="passport-guest">
                <p>Kết nối ví để xem số dư và tham gia bàn chơi.</p>
                <button type="button" className="btn btn-gold btn-full" onClick={connect}>
                  Kết nối ví
                </button>
              </div>
            ) : !isCorrectNetwork ? (
              <div className="passport-guest">
                <p>Chuyển sang mạng local #{EXPECTED_CHAIN_ID} để tiếp tục.</p>
                <button
                  type="button"
                  className="btn btn-warning btn-full"
                  onClick={switchToLocalNetwork}
                >
                  Chuyển mạng
                </button>
              </div>
            ) : !player.registered ? (
              <div className="passport-guest">
                <div className="passport-addr mono-text">{shortenAddress(account)}</div>
                <p>Đăng ký một lần để nhận 1.000 điểm khởi đầu.</p>
                <button
                  type="button"
                  className="btn btn-gold btn-full"
                  disabled={isTxBusy || !contractDeployed}
                  onClick={handleRegister}
                >
                  Nhận 1.000 điểm
                </button>
              </div>
            ) : (
              <div className="passport-stats-wrap">
                <div className="passport-addr mono-text" title={account}>
                  {shortenAddress(account)}
                </div>

                <div className="passport-balance">
                  <span>Số dư</span>
                  <strong>{player.balance.toLocaleString("vi-VN")} điểm</strong>
                </div>

                <div className="passport-metrics">
                  <div>
                    <span>Đã chơi</span>
                    <strong>{player.gamesPlayed}</strong>
                  </div>
                  <div>
                    <span>Thắng</span>
                    <strong>{player.gamesWon}</strong>
                  </div>
                  <div>
                    <span>Tỉ lệ</span>
                    <strong>{winRate}%</strong>
                  </div>
                </div>

                {player.activeRoomId > 0 ? (
                  <button
                    type="button"
                    className="btn btn-gold btn-full"
                    onClick={() => onOpenRoom(player.activeRoomId)}
                  >
                    Vào Bàn #{player.activeRoomId} →
                  </button>
                ) : player.balance < BET_AMOUNT ? (
                  <p className="passport-warn">Không đủ {BET_AMOUNT} điểm để vào bàn.</p>
                ) : (
                  <button
                    type="button"
                    className="btn btn-gold btn-full"
                    disabled={isTxBusy}
                    onClick={handleCreateRoom}
                  >
                    + Tạo bàn mới
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 9-Hand Rankings */}
          <div className="side-card">
            <div className="side-card-header">
              <h3>Thứ tự bài mạnh</h3>
              <span className="side-tag">5 lá</span>
            </div>

            <ul className="hand-rank-list">
              {HAND_RANKINGS.map((h) => (
                <li key={h.level} className="hand-rank-row">
                  <div className="hand-rank-info">
                    <strong>
                      <span className="rank-tier">{h.level}</span> {h.name}
                    </strong>
                  </div>
                  <div className="hand-rank-cards" aria-hidden="true">
                    {h.cards.map((c, idx) => (
                      <span key={c} className={`mini-chip-card ${h.red[idx] ? "red" : "black"}`}>
                        {c}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Commit-Reveal Explainer */}
          <div className="side-card">
            <div className="side-card-header">
              <h3>Chia bài minh bạch</h3>
              <span className="side-tag">On-Chain</span>
            </div>
            <div className="cr-steps">
              <div className="cr-step">
                <span className="cr-num">1</span>
                <div>
                  <strong>Khóa mã băm</strong>
                  <p>Mỗi ví tạo chuỗi bí mật riêng và gửi hash lên hợp đồng.</p>
                </div>
              </div>
              <div className="cr-step">
                <span className="cr-num">2</span>
                <div>
                  <strong>Mở khóa chia bài</strong>
                  <p>Hợp đồng đối chiếu hash, tráo 52 lá và chia cho cả bàn.</p>
                </div>
              </div>
              <div className="cr-step">
                <span className="cr-num">3</span>
                <div>
                  <strong>Tự động trả thưởng</strong>
                  <p>Kết thúc ván, điểm Pot cộng thẳng vào ví người thắng.</p>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
