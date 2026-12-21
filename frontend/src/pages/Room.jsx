import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BET_AMOUNT,
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  MIN_RAISE,
  getWriteContract
} from "../lib/pokerContract.js";
import {
  FINISH_REASON,
  FINISH_REASON_LABELS,
  GAME_STATE,
  GAME_STATE_LABELS,
  HAND_CATEGORY_LABELS,
  formatCardLabel,
  isBettingState,
  isSameAddress,
  shortenAddress
} from "../lib/cardUtils.js";
import {
  computeCommitment,
  generateSecret,
  isValidBytes32,
  loadLocalSecret,
  saveLocalSecret
} from "../lib/commitment.js";
import {
  addOneLocalBotToRoom,
  cleanupRoomBotSecrets,
  commitLocalBots,
  isLocalBotSupported,
  loadRoomBots,
  playLocalBotBetTurn,
  revealLocalBots
} from "../lib/localBots.js";
import { parseContractError } from "../lib/errors.js";
import { usePokerRoom } from "../hooks/usePokerRoom.js";
import PokerTable from "../components/PokerTable.jsx";
import PlayingCard from "../components/PlayingCard.jsx";
import TxStatus from "../components/TxStatus.jsx";

export default function Room({ roomId, wallet, onBackToLobby, onOpenRoom }) {
  const {
    provider,
    account,
    isCorrectNetwork,
    contractDeployed,
    player,
    refreshPlayer,
    getSigner
  } = wallet;

  const canViewRoom = Boolean(provider && contractDeployed && (!account || isCorrectNetwork));

  const { room, seats, maxRaise, chainNow, isLoading, error, refreshRoom } = usePokerRoom({
    roomId,
    provider,
    account,
    isCorrectNetwork: canViewRoom,
    contractDeployed
  });

  const [txState, setTxState] = useState({ status: "idle" });
  const [copiedId, setCopiedId] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [manualSecret, setManualSecret] = useState("");
  const [secretVersion, setSecretVersion] = useState(0);
  const [raiseInput, setRaiseInput] = useState(String(MIN_RAISE));

  // Chế độ Test 1 mình (Bot Local Hardhat)
  const [botAddresses, setBotAddresses] = useState(() => loadRoomBots(roomId));
  const [autoBot, setAutoBot] = useState(true);
  const [botStatus, setBotStatus] = useState("");
  const [isBotBusy, setIsBotBusy] = useState(false);
  const botBusyRef = useRef(false);

  useEffect(() => {
    setTxState({ status: "idle" });
    setManualSecret("");
    setCopiedSecret(false);
    setRaiseInput(String(MIN_RAISE));
    setBotAddresses(loadRoomBots(roomId));
    setBotStatus("");
  }, [account, wallet.chainId, roomId]);

  useEffect(() => {
    if (
      room &&
      (room.state === GAME_STATE.FINISHED || room.state === GAME_STATE.CANCELLED)
    ) {
      cleanupRoomBotSecrets(room.id);
    }
  }, [room]);

  const isTxBusy = txState.status === "signing" || txState.status === "pending";

  const mySeat = useMemo(() => {
    if (!account || !seats.length) return null;
    return seats.find((s) => s.occupied && isSameAddress(s.player, account)) || null;
  }, [account, seats]);

  const activeBotsInRoom = useMemo(() => {
    if (!seats.length || !botAddresses.length) return [];
    return seats.filter(
      (s) => s.occupied && botAddresses.some((b) => isSameAddress(b, s.player))
    );
  }, [seats, botAddresses]);

  const pendingCommitBots = useMemo(
    () => activeBotsInRoom.filter((s) => !s.hasCommitted),
    [activeBotsInRoom]
  );

  const pendingRevealBots = useMemo(
    () => activeBotsInRoom.filter((s) => s.hasCommitted && !s.hasRevealed),
    [activeBotsInRoom]
  );

  const isBotTurnNow = useMemo(() => {
    if (!room || !isBettingState(room.state) || !seats.length) return false;
    const turnSeat = seats[room.currentTurnSeat];
    if (!turnSeat || !turnSeat.occupied || turnSeat.folded || turnSeat.isAllIn) return false;
    return botAddresses.some((b) => isSameAddress(b, turnSeat.player));
  }, [room, seats, botAddresses]);

  const savedSecret = useMemo(() => {
    void secretVersion;
    if (!account || !room) return null;
    return loadLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, room.id, account);
  }, [account, room, secretVersion]);

  const savedSecretMatchesOnChain = useMemo(() => {
    if (!savedSecret || !mySeat || !mySeat.hasCommitted || !room || !account) return false;
    try {
      const expected = computeCommitment(
        EXPECTED_CHAIN_ID,
        CONTRACT_ADDRESS,
        room.id,
        account,
        savedSecret
      );
      return expected.toLowerCase() === mySeat.commitment.toLowerCase();
    } catch {
      return false;
    }
  }, [savedSecret, mySeat, room, account]);

  const manualSecretMatchesOnChain = useMemo(() => {
    const trimmed = manualSecret.trim();
    if (!isValidBytes32(trimmed) || !mySeat || !mySeat.hasCommitted || !room || !account) {
      return false;
    }
    try {
      const expected = computeCommitment(
        EXPECTED_CHAIN_ID,
        CONTRACT_ADDRESS,
        room.id,
        account,
        trimmed
      );
      return expected.toLowerCase() === mySeat.commitment.toLowerCase();
    } catch {
      return false;
    }
  }, [manualSecret, mySeat, room, account]);

  // Bot actions
  const handleAddBots = async (countToAdd) => {
    if (!room || botBusyRef.current) return;
    const maxCanAdd = Math.min(countToAdd, 4 - room.playerCount);
    if (maxCanAdd <= 0) return;

    botBusyRef.current = true;
    setIsBotBusy(true);
    setBotStatus(`Đang đưa ${maxCanAdd} Bot Local vào bàn...`);
    try {
      const occupied = seats.filter((s) => s.occupied).map((s) => s.player);
      let latestBots = botAddresses;
      for (let i = 0; i < maxCanAdd; i++) {
        const res = await addOneLocalBotToRoom(room.id, account, occupied);
        occupied.push(res.botAddress);
        latestBots = res.botAddresses;
        setBotAddresses(latestBots);
      }
      setBotStatus(`Đã thêm ${maxCanAdd} Bot vào Bàn #${room.id}.`);
      await refreshRoom();
    } catch (err) {
      setBotStatus(`Lỗi Bot: ${parseContractError(err)}`);
    } finally {
      botBusyRef.current = false;
      setIsBotBusy(false);
    }
  };

  const handleBotsCommit = useCallback(async () => {
    if (!room || botBusyRef.current || pendingCommitBots.length === 0) return;
    botBusyRef.current = true;
    setIsBotBusy(true);
    setBotStatus(`Đang cho ${pendingCommitBots.length} Bot gửi Commit hash...`);
    try {
      const done = await commitLocalBots(room.id, seats, botAddresses);
      setBotStatus(`Đã gửi Commit thành công cho ${done} Bot.`);
      await refreshRoom();
    } catch (err) {
      setBotStatus(`Lỗi Bot Commit: ${parseContractError(err)}`);
    } finally {
      botBusyRef.current = false;
      setIsBotBusy(false);
    }
  }, [room, pendingCommitBots.length, seats, botAddresses, refreshRoom]);

  const handleBotsReveal = useCallback(async () => {
    if (!room || botBusyRef.current || pendingRevealBots.length === 0) return;
    botBusyRef.current = true;
    setIsBotBusy(true);
    setBotStatus(`Đang cho ${pendingRevealBots.length} Bot công khai secret (Reveal)...`);
    try {
      const done = await revealLocalBots(room.id, seats, botAddresses);
      setBotStatus(`Đã Reveal thành công cho ${done} Bot.`);
      await Promise.all([refreshRoom(), refreshPlayer()]);
    } catch (err) {
      setBotStatus(`Lỗi Bot Reveal: ${parseContractError(err)}`);
    } finally {
      botBusyRef.current = false;
      setIsBotBusy(false);
    }
  }, [room, pendingRevealBots.length, seats, botAddresses, refreshRoom, refreshPlayer]);

  const handleBotBetTurn = useCallback(async () => {
    if (!room || botBusyRef.current || !isBotTurnNow) return;
    botBusyRef.current = true;
    setIsBotBusy(true);
    setBotStatus(`Bot Ghế #${room.currentTurnSeat + 1} đang suy nghĩ...`);
    try {
      const res = await playLocalBotBetTurn(room, seats, botAddresses);
      if (res) {
        const actionMap = {
          check: "Xem bài (Check)",
          call: `Theo cược (Call +${res.amount}đ)`,
          raise: `Tố thêm (Raise +${res.amount}đ)`,
          fold: "Bỏ bài (Fold)"
        };
        setBotStatus(
          `Bot ${shortenAddress(res.player)} đã chọn: ${actionMap[res.action] || res.action}`
        );
      }
      await Promise.all([refreshRoom(), refreshPlayer()]);
    } catch (err) {
      setBotStatus(`Lỗi Bot cược: ${parseContractError(err)}`);
    } finally {
      botBusyRef.current = false;
      setIsBotBusy(false);
    }
  }, [room, isBotTurnNow, seats, botAddresses, refreshRoom, refreshPlayer]);

  // Tự động điều khiển Bot theo từng giai đoạn (Commit / Reveal / Vòng cược)
  useEffect(() => {
    if (!autoBot || !room || !isLocalBotSupported() || botBusyRef.current) return undefined;
    if (chainNow >= room.deadline) return undefined;

    if (room.state === GAME_STATE.COMMITTING && pendingCommitBots.length > 0) {
      const t = setTimeout(() => handleBotsCommit(), 650);
      return () => clearTimeout(t);
    }
    if (room.state === GAME_STATE.REVEALING && pendingRevealBots.length > 0) {
      const t = setTimeout(() => handleBotsReveal(), 650);
      return () => clearTimeout(t);
    }
    if (isBettingState(room.state) && isBotTurnNow) {
      const t = setTimeout(() => handleBotBetTurn(), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [
    autoBot,
    room,
    chainNow,
    pendingCommitBots.length,
    pendingRevealBots.length,
    isBotTurnNow,
    handleBotsCommit,
    handleBotsReveal,
    handleBotBetTurn
  ]);

  const runRoomTx = async (label, actionFn, onSuccess) => {
    setTxState({ status: "signing", label });
    try {
      const signer = await getSigner();
      const contract = getWriteContract(signer);
      const tx = await actionFn(contract);
      setTxState({ status: "pending", label, hash: tx.hash });
      await tx.wait();
      setTxState({ status: "success", label, hash: tx.hash });
      await Promise.all([refreshRoom(), refreshPlayer()]);
      if (onSuccess) await onSuccess(contract);
    } catch (err) {
      setTxState({
        status: "error",
        label,
        error: parseContractError(err)
      });
    }
  };

  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(String(roomId));
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopySecret = async () => {
    if (!savedSecret) return;
    try {
      await navigator.clipboard.writeText(savedSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleJoin = () =>
    runRoomTx(`Tham gia Bàn #${roomId} (khóa ${BET_AMOUNT} điểm)`, (c) => c.joinRoom(roomId));

  const handleLeave = () =>
    runRoomTx(`Rời Bàn #${roomId} và nhận lại ${BET_AMOUNT} điểm`, (c) => c.leaveRoom(roomId));

  const handleCancelWaiting = () =>
    runRoomTx(`Hủy Bàn #${roomId} và hoàn điểm cho cả bàn`, (c) => c.cancelWaiting(roomId));

  const handleStartGame = () =>
    runRoomTx(`Bắt đầu ván Texas Hold'em Bàn #${roomId}`, (c) => c.startGame(roomId));

  const handleCommit = async () => {
    if (!room || !account || !mySeat) return;
    if (mySeat.hasCommitted) return;

    let secretToUse = loadLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, room.id, account);
    if (!secretToUse) {
      try {
        secretToUse = generateSecret();
        saveLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, room.id, account, secretToUse);
        setSecretVersion((v) => v + 1);
      } catch (err) {
        setTxState({ status: "error", label: "Tạo secret cục bộ", error: err.message });
        return;
      }
    }

    const commitment = computeCommitment(
      EXPECTED_CHAIN_ID,
      CONTRACT_ADDRESS,
      room.id,
      account,
      secretToUse
    );
    await runRoomTx(`Gửi cam kết bí mật (Commit) cho Bàn #${room.id}`, (c) =>
      c.commitSeed(room.id, commitment)
    );
  };

  const handleReveal = async (secretValue) => {
    if (!room || !account || !mySeat) return;
    if (!isValidBytes32(secretValue)) {
      setTxState({ status: "error", label: "Reveal", error: "Secret không hợp lệ." });
      return;
    }
    const expected = computeCommitment(
      EXPECTED_CHAIN_ID,
      CONTRACT_ADDRESS,
      room.id,
      account,
      secretValue
    );
    if (expected.toLowerCase() !== mySeat.commitment.toLowerCase()) {
      setTxState({
        status: "error",
        label: "Reveal",
        error: "Secret không khớp với hash cam kết đã ghi trên blockchain."
      });
      return;
    }
    await runRoomTx(`Công khai secret (Reveal) để chia bài Bàn #${room.id}`, (c) =>
      c.revealSeed(room.id, secretValue)
    );
  };

  const handleRestoreManualSecret = (e) => {
    e.preventDefault();
    const trimmed = manualSecret.trim();
    if (!manualSecretMatchesOnChain || !room || !account) return;
    saveLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, room.id, account, trimmed);
    setManualSecret("");
    setSecretVersion((v) => v + 1);
  };

  // Texas Hold'em Betting Actions
  const handleCheck = () =>
    runRoomTx(`Xem bài (Check) — ${GAME_STATE_LABELS[room.state]}`, (c) => c.check(room.id));

  const handleCall = () => {
    const toCall = Math.max(0, room.currentBet - (mySeat?.streetBet || 0));
    return runRoomTx(`Theo cược (Call +${toCall} điểm)`, (c) => c.call(room.id));
  };

  const handleRaise = (customAmount) => {
    const amount = Number(customAmount ?? raiseInput);
    if (!Number.isInteger(amount) || amount < MIN_RAISE) {
      setTxState({
        status: "error",
        label: "Tố thêm (Raise)",
        error: `Mức tố thêm phải là số nguyên từ ${MIN_RAISE} điểm trở lên.`
      });
      return;
    }
    return runRoomTx(`Tố thêm (Raise +${amount} điểm)`, (c) => c.raise(room.id, amount));
  };

  const handleFold = () =>
    runRoomTx(`Bỏ bài (Fold) tại Bàn #${room.id}`, (c) => c.fold(room.id));

  const handleClaimTimeout = () =>
    runRoomTx(`Xử lý hết hạn (claimTimeout) cho Bàn #${roomId}`, (c) => c.claimTimeout(roomId));

  const handleCreateNewRoom = () =>
    runRoomTx(
      `Mở bàn Texas Hold'em mới (Ante ${BET_AMOUNT} điểm)`,
      (c) => c.createRoom(),
      async (c) => {
        const p = await c.getPlayer(account);
        const nextId = Number(p.activeRoomId);
        if (nextId > 0) onOpenRoom(nextId);
      }
    );

  if (!canViewRoom) {
    return (
      <section className="page-container">
        <div className="room-top-bar">
          <button type="button" className="btn btn-ghost" onClick={onBackToLobby}>
            ← Về sảnh chờ
          </button>
        </div>
        <div className="alert-card alert-warn">
          Vui lòng kết nối ví MetaMask đúng mạng PokerSol Local ({EXPECTED_CHAIN_ID}) và đảm bảo
          Hardhat node đang chạy để xem và tương tác với Bàn #{roomId}.
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-container">
        <div className="room-top-bar">
          <button type="button" className="btn btn-ghost" onClick={onBackToLobby}>
            ← Về sảnh chờ
          </button>
        </div>
        <div className="alert-card alert-error" role="alert">
          {error}
        </div>
      </section>
    );
  }

  if (!room) {
    return (
      <section className="page-container">
        <div className="room-top-bar">
          <button type="button" className="btn btn-ghost" onClick={onBackToLobby}>
            ← Về sảnh chờ
          </button>
        </div>
        <div className="empty-state">Đang tải dữ liệu Bàn #{roomId} từ blockchain...</div>
      </section>
    );
  }

  const isHost = isSameAddress(account, room.host);
  const isBetting = isBettingState(room.state);
  const secondsLeft = Math.max(0, room.deadline - chainNow);
  const isExpired =
    (room.state === GAME_STATE.WAITING ||
      room.state === GAME_STATE.COMMITTING ||
      room.state === GAME_STATE.REVEALING ||
      isBetting) &&
    chainNow >= room.deadline;

  const isMyTurn = Boolean(
    isBetting &&
      mySeat &&
      !mySeat.folded &&
      !mySeat.isAllIn &&
      room.currentTurnSeat === mySeat.seatIndex &&
      !isExpired
  );
  const toCall = mySeat ? Math.max(0, room.currentBet - mySeat.streetBet) : 0;
  const turnSeatObj = seats[room.currentTurnSeat];

  const canJoinThisRoom =
    room.state === GAME_STATE.WAITING &&
    !isExpired &&
    !mySeat &&
    room.playerCount < 4 &&
    player.registered &&
    player.activeRoomId === 0 &&
    player.balance >= BET_AMOUNT;

  const isShowdown =
    room.state === GAME_STATE.FINISHED && room.finishReason === FINISH_REASON.SHOWDOWN;
  const isFoldWin =
    room.state === GAME_STATE.FINISHED && room.finishReason === FINISH_REASON.FOLD_WIN;
  const isCancelled = room.state === GAME_STATE.CANCELLED;

  const showSoloBotPanel =
    isLocalBotSupported() &&
    !isExpired &&
    (room.state === GAME_STATE.WAITING ||
      (activeBotsInRoom.length > 0 &&
        (room.state === GAME_STATE.COMMITTING ||
          room.state === GAME_STATE.REVEALING ||
          isBetting)));

  return (
    <section className="page-container">
      <div className="room-top-bar">
        <div className="room-nav-left">
          <button type="button" className="btn btn-ghost" onClick={onBackToLobby}>
            ← Về sảnh
          </button>
        </div>

        <div className="room-nav-right">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyRoomId}>
            {copiedId ? "✓ Đã sao chép ID" : `Copy ID: #${room.id}`}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={refreshRoom}
            disabled={isLoading}
          >
            {isLoading ? "Đang đồng bộ..." : "Đồng bộ"}
          </button>
        </div>
      </div>

      <TxStatus txState={txState} onDismiss={() => setTxState({ status: "idle" })} />

      <PokerTable
        room={room}
        seats={seats}
        currentAccount={account}
        botAddresses={botAddresses}
        secondsLeft={secondsLeft}
        isExpired={isExpired}
      />

      {/* Bảng điều khiển thao tác */}
      <div className="action-dock">
        {room.state === GAME_STATE.WAITING && (
          <div className="dock-content">
            <div>
              <h2>Đang chờ người chơi</h2>
              <p>
                Hiện có <strong>{room.playerCount}/4</strong> người trên bàn. Cần tối thiểu 2 người
                để bắt đầu.
              </p>
            </div>

            <div className="dock-buttons">
              {canJoinThisRoom && (
                <button
                  type="button"
                  className="btn btn-gold"
                  disabled={isTxBusy}
                  onClick={handleJoin}
                >
                  Vào bàn
                </button>
              )}

              {isHost && !isExpired && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isTxBusy || room.playerCount < 2}
                    onClick={handleStartGame}
                  >
                    Bắt đầu ván
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isTxBusy}
                    onClick={handleCancelWaiting}
                  >
                    Hủy bàn
                  </button>
                </>
              )}

              {mySeat && !isHost && !isExpired && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={isTxBusy}
                  onClick={handleLeave}
                >
                  Rời bàn
                </button>
              )}

              {isExpired && (
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={isTxBusy}
                  onClick={handleCancelWaiting}
                >
                  Hủy bàn hết hạn
                </button>
              )}
            </div>
          </div>
        )}

        {room.state === GAME_STATE.COMMITTING && (
          <div className="dock-content">
            <div>
              <h2>Xác thực chia bài</h2>
              <p>
                Tiến độ: <strong>{room.commitCount}/{room.playerCount}</strong> người đã xác nhận.
              </p>
            </div>

            <div className="dock-buttons">
              {mySeat && !mySeat.hasCommitted && !isExpired && (
                <button
                  type="button"
                  className="btn btn-gold btn-lg"
                  disabled={isTxBusy}
                  onClick={handleCommit}
                >
                  Gửi cam kết
                </button>
              )}

              {mySeat && mySeat.hasCommitted && (
                <div className="secret-backup-box">
                  <span className="pill-ok">✓ Đã gửi cam kết</span>
                  {savedSecret && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleCopySecret}
                    >
                      {copiedSecret ? "✓ Đã sao chép" : "Sao lưu khóa"}
                    </button>
                  )}
                </div>
              )}

              {isExpired && (
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={isTxBusy}
                  onClick={handleClaimTimeout}
                >
                  Xử lý hết giờ
                </button>
              )}
            </div>
          </div>
        )}

        {room.state === GAME_STATE.REVEALING && (
          <div className="dock-content">
            <div>
              <h2>Mở khóa chia bài</h2>
              <p>
                Tiến độ: <strong>{room.revealCount}/{room.playerCount}</strong> người đã mở khóa.
              </p>
            </div>

            <div className="dock-buttons-col">
              {mySeat && !mySeat.hasRevealed && !isExpired && (
                <>
                  {savedSecretMatchesOnChain ? (
                    <div className="reveal-ready-row">
                      <button
                        type="button"
                        className="btn btn-gold btn-lg"
                        disabled={isTxBusy}
                        onClick={() => handleReveal(savedSecret)}
                      >
                        Mở khóa &amp; Chia bài
                      </button>
                    </div>
                  ) : (
                    <div className="secret-missing-box" role="alert">
                      <strong>Không tìm thấy khóa đã lưu trên trình duyệt này.</strong>
                      <form className="restore-secret-form" onSubmit={handleRestoreManualSecret}>
                        <input
                          type="password"
                          placeholder="Dán khóa 0x..."
                          value={manualSecret}
                          onChange={(e) => setManualSecret(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={!manualSecretMatchesOnChain}
                        >
                          Khôi phục
                        </button>
                      </form>
                    </div>
                  )}
                </>
              )}

              {mySeat && mySeat.hasRevealed && (
                <span className="pill-ok">✓ Đã mở khóa, chờ các người chơi khác...</span>
              )}

              {isExpired && (
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={isTxBusy}
                  onClick={handleClaimTimeout}
                >
                  Xử lý hết giờ
                </button>
              )}
            </div>
          </div>
        )}

        {/* Betting HUD */}
        {isBetting && (
          <div className="betting-hud">
            <div className="betting-hud-top">
              <div>
                <h2>
                  {GAME_STATE_LABELS[room.state]} ·{" "}
                  {isMyTurn ? (
                    <span className="gold-text">Lượt của bạn</span>
                  ) : (
                    <span>
                      Chờ Ghế #{room.currentTurnSeat + 1} · {shortenAddress(turnSeatObj?.player)}
                    </span>
                  )}
                </h2>
                <p>
                  Pot: <strong>{room.pot}đ</strong> · Cược vòng này:{" "}
                  <strong>{room.currentBet}đ</strong>
                  {mySeat && (
                    <>
                      {" "}· Số dư: <strong>{player.balance.toLocaleString("vi-VN")}đ</strong>
                    </>
                  )}
                </p>
              </div>

              {isExpired && (
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={isTxBusy}
                  onClick={handleClaimTimeout}
                >
                  Bỏ lượt quá hạn
                </button>
              )}
            </div>

            {isMyTurn && (
              <div className="betting-controls">
                <div className="bet-primary-actions">
                  <button
                    type="button"
                    className="btn btn-danger btn-lg"
                    disabled={isTxBusy}
                    onClick={handleFold}
                  >
                    Bỏ bài
                  </button>

                  {toCall === 0 ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={isTxBusy}
                      onClick={handleCheck}
                    >
                      Check
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={isTxBusy}
                      onClick={handleCall}
                    >
                      Theo +{toCall}đ
                    </button>
                  )}
                </div>

                {maxRaise >= MIN_RAISE && (
                  <div className="bet-raise-bar">
                    <div className="quick-raise-chips">
                      {[10, 20, 50, 100]
                        .filter((v) => v <= maxRaise)
                        .map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className={`chip-preset-btn ${
                              Number(raiseInput) === preset ? "active" : ""
                            }`}
                            onClick={() => setRaiseInput(String(preset))}
                            disabled={isTxBusy}
                          >
                            +{preset}
                          </button>
                        ))}
                      <button
                        type="button"
                        className={`chip-preset-btn ${
                          Number(raiseInput) === maxRaise ? "active" : ""
                        }`}
                        onClick={() => setRaiseInput(String(maxRaise))}
                        disabled={isTxBusy}
                      >
                        All-In
                      </button>
                    </div>

                    <div className="raise-submit-row">
                      <input
                        type="number"
                        min={MIN_RAISE}
                        max={maxRaise}
                        step={10}
                        value={raiseInput}
                        onChange={(e) => setRaiseInput(e.target.value)}
                        aria-label="Số điểm tố thêm"
                        disabled={isTxBusy}
                      />
                      <button
                        type="button"
                        className="btn btn-gold btn-lg"
                        disabled={
                          isTxBusy ||
                          Number(raiseInput) < MIN_RAISE ||
                          Number(raiseInput) > maxRaise
                        }
                        onClick={() => handleRaise(raiseInput)}
                      >
                        Tố +{raiseInput || 0}đ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {(isShowdown || isFoldWin || isCancelled) && (
          <div className="result-summary-panel">
            <div className="result-header">
              <div>
                <h2>
                  {isShowdown
                    ? room.winnerCount > 1
                      ? `Hòa · ${room.winnerCount} người thắng`
                      : "Kết quả ván đấu"
                    : isFoldWin
                      ? "Thắng ván"
                      : "Bàn đã hủy"}
                </h2>
                <p>
                  {FINISH_REASON_LABELS[room.finishReason]} · Tổng Pot:{" "}
                  <strong>{room.totalPot}đ</strong> · Số dư:{" "}
                  <strong>{player.balance.toLocaleString("vi-VN")}đ</strong>
                </p>
              </div>

              <div className="dock-buttons">
                <button type="button" className="btn btn-ghost" onClick={onBackToLobby}>
                  Về sảnh
                </button>
                {player.registered &&
                  player.activeRoomId === 0 &&
                  player.balance >= BET_AMOUNT && (
                    <button
                      type="button"
                      className="btn btn-gold"
                      disabled={isTxBusy}
                      onClick={handleCreateNewRoom}
                    >
                      Ván mới
                    </button>
                  )}
              </div>
            </div>

            {isShowdown && (
              <div className="result-board-strip">
                <span>Bài chung:</span>
                <div className="inline-cards">
                  {room.communityCards.map((cid, idx) => (
                    <PlayingCard key={`sum-board-${idx}-${cid}`} cardId={cid} size="xs" />
                  ))}
                </div>
              </div>
            )}

            <div className="result-table-wrap">
              <table className="result-table">
                <thead>
                  <tr>
                    <th>Ghế</th>
                    <th>Người chơi</th>
                    {isShowdown && <th>Bài riêng</th>}
                    {isShowdown && <th>Bộ bài</th>}
                    <th>Đã cược</th>
                    <th>Nhận</th>
                  </tr>
                </thead>
                <tbody>
                  {seats
                    .filter((s) => s.occupied)
                    .map((seat) => {
                      const isWin =
                        (isShowdown || isFoldWin) &&
                        room.winners.some((w) => isSameAddress(w, seat.player));
                      const isBot = botAddresses.some((b) => isSameAddress(b, seat.player));
                      return (
                        <tr key={seat.seatIndex} className={isWin ? "row-winner" : ""}>
                          <td>#{seat.seatIndex + 1}</td>
                          <td title={seat.player}>
                            {shortenAddress(seat.player)}
                            {isSameAddress(seat.player, account) && (
                              <span className="mini-badge badge-me">Bạn</span>
                            )}
                            {isBot && <span className="mini-badge badge-bot">Bot</span>}
                            {isWin && <span className="mini-badge badge-win">Thắng</span>}
                          </td>
                          {isShowdown && (
                            <td>
                              {seat.folded ? (
                                <span className="inline-note">Bỏ bài</span>
                              ) : (
                                <div className="inline-cards">
                                  {seat.holeCards.map((cid, idx) => (
                                    <PlayingCard
                                      key={`${seat.seatIndex}-res-${idx}-${cid}`}
                                      cardId={cid}
                                      size="xs"
                                    />
                                  ))}
                                  <span className="sr-only">
                                    {seat.holeCards.map(formatCardLabel).join(" ")}
                                  </span>
                                </div>
                              )}
                            </td>
                          )}
                          {isShowdown && (
                            <td>
                              {seat.folded
                                ? "—"
                                : HAND_CATEGORY_LABELS[seat.handCategory]}
                            </td>
                          )}
                          <td>{seat.totalBet}đ</td>
                          <td>
                            <strong>+{seat.payout}đ</strong>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Bot Panel */}
      {showSoloBotPanel && (
        <div className="solo-bot-panel">
          <div className="solo-bot-header">
            <div>
              <h3>Chơi với Bot</h3>
              <p>Thêm người chơi tự động để kiểm thử ngay trên một máy.</p>
            </div>

            <label className="checkbox-label solo-bot-toggle">
              <input
                type="checkbox"
                checked={autoBot}
                onChange={(e) => setAutoBot(e.target.checked)}
              />
              Tự động đánh
            </label>
          </div>

          <div className="solo-bot-actions">
            {room.state === GAME_STATE.WAITING && room.playerCount < 4 && (
              <>
                <button
                  type="button"
                  className="btn btn-glass btn-sm"
                  disabled={isBotBusy || isTxBusy}
                  onClick={() => handleAddBots(1)}
                >
                  {isBotBusy ? "Đang thêm..." : "+ Thêm 1 Bot"}
                </button>
                {4 - room.playerCount > 1 && (
                  <button
                    type="button"
                    className="btn btn-glass btn-sm"
                    disabled={isBotBusy || isTxBusy}
                    onClick={() => handleAddBots(4 - room.playerCount)}
                  >
                    + Đủ 4 người
                  </button>
                )}
              </>
            )}

            {room.state === GAME_STATE.COMMITTING && pendingCommitBots.length > 0 && (
              <button
                type="button"
                className="btn btn-glass btn-sm"
                disabled={isBotBusy}
                onClick={handleBotsCommit}
              >
                {isBotBusy ? "Đang xử lý..." : "Bot xác nhận ngay"}
              </button>
            )}

            {room.state === GAME_STATE.REVEALING && pendingRevealBots.length > 0 && (
              <button
                type="button"
                className="btn btn-glass btn-sm"
                disabled={isBotBusy}
                onClick={handleBotsReveal}
              >
                {isBotBusy ? "Đang xử lý..." : "Bot mở khóa ngay"}
              </button>
            )}

            {isBetting && isBotTurnNow && (
              <button
                type="button"
                className="btn btn-glass btn-sm"
                disabled={isBotBusy}
                onClick={handleBotBetTurn}
              >
                {isBotBusy ? "Đang đánh..." : "Bot đi lượt này"}
              </button>
            )}

            {botStatus && <span className="solo-bot-status">{botStatus}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
