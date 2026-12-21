import { shortenAddress } from "../lib/cardUtils.js";
import { EXPECTED_CHAIN_ID, EXPECTED_NETWORK_NAME } from "../lib/pokerContract.js";

export default function WalletHeader({
  wallet,
  activeTab,
  onNavigate,
  activeRoomId,
  onOpenRoom
}) {
  const {
    hasMetaMask,
    account,
    isCorrectNetwork,
    contractDeployed,
    player,
    isConnecting,
    connect,
    switchToLocalNetwork
  } = wallet;

  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="header-brand">
          <button
            type="button"
            className="brand-button"
            onClick={() => onNavigate("lobby")}
            aria-label="Về sảnh PokerSol DApp"
          >
            <span className="brand-crest" aria-hidden="true">
              <svg viewBox="0 0 36 36" width="36" height="36">
                <defs>
                  <linearGradient id="goldCoin" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f5d576" />
                    <stop offset="55%" stopColor="#c99738" />
                    <stop offset="100%" stopColor="#8c621b" />
                  </linearGradient>
                </defs>
                <circle cx="18" cy="18" r="17" fill="#0d1f18" stroke="url(#goldCoin)" strokeWidth="2" />
                <circle cx="18" cy="18" r="13.5" fill="none" stroke="url(#goldCoin)" strokeWidth="0.9" strokeDasharray="3 2" />
                <path
                  d="M18 9 C14.5 14 10.5 16.5 10.5 20.2 C10.5 22.8 12.6 24.4 14.8 24.4 C16.1 24.4 17.1 23.8 17.6 23.1 L16.2 26.8 L19.8 26.8 L18.4 23.1 C18.9 23.8 19.9 24.4 21.2 24.4 C23.4 24.4 25.5 22.8 25.5 20.2 C25.5 16.5 21.5 14 18 9 Z"
                  fill="url(#goldCoin)"
                />
              </svg>
            </span>
            <span className="brand-wordmark">
              <strong>POKERSOL</strong>
              <small>Web3 Poker</small>
            </span>
          </button>

          <nav className="header-nav" aria-label="Điều hướng chính">
            <button
              type="button"
              className={`nav-btn ${activeTab === "lobby" ? "active" : ""}`}
              onClick={() => onNavigate("lobby")}
            >
              Sảnh bàn
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "history" ? "active" : ""}`}
              onClick={() => onNavigate("history")}
            >
              Lịch sử
            </button>
            {activeRoomId > 0 && (
              <button
                type="button"
                className={`nav-btn nav-btn-live ${activeTab === "room" ? "active" : ""}`}
                onClick={() => onOpenRoom(activeRoomId)}
              >
                <span className="live-pulse" aria-hidden="true" />
                Bàn #{activeRoomId}
              </button>
            )}
          </nav>
        </div>

        <div className="header-wallet">
          {account && (
            <div
              className={`network-pill ${isCorrectNetwork ? "ok" : "warn"}`}
              title={`Yêu cầu mạng ${EXPECTED_NETWORK_NAME} (Chain ID ${EXPECTED_CHAIN_ID})`}
            >
              <span className="status-dot" aria-hidden="true" />
              {isCorrectNetwork
                ? `Local #${EXPECTED_CHAIN_ID}`
                : `Sai mạng`}
            </div>
          )}

          {account && !isCorrectNetwork && (
            <button
              type="button"
              className="btn btn-warning btn-sm"
              onClick={switchToLocalNetwork}
            >
              Đổi mạng Local
            </button>
          )}

          {account && isCorrectNetwork && contractDeployed && (
            <div className="balance-pill" aria-label="Số dư điểm hiện tại">
              <span className="chip-dot" aria-hidden="true" />
              {player.registered ? (
                <strong>{player.balance.toLocaleString("vi-VN")} pts</strong>
              ) : (
                <span>Chưa đăng ký</span>
              )}
            </div>
          )}

          {!hasMetaMask ? (
            <a
              className="btn btn-gold btn-sm"
              href="https://metamask.io/download/"
              target="_blank"
              rel="noreferrer"
            >
              Cài MetaMask
            </a>
          ) : account ? (
            <div className="address-pill" title={account}>
              <span className="wallet-orb" aria-hidden="true" />
              <span>{shortenAddress(account)}</span>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-gold"
              onClick={connect}
              disabled={isConnecting}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M16 12h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="16" cy="12" r="1.4" fill="currentColor" />
              </svg>
              {isConnecting ? "Đang kết nối..." : "Kết nối ví"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
