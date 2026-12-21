export default function TxStatus({ txState, onDismiss }) {
  if (!txState || txState.status === "idle") return null;

  const { status, label, hash, error } = txState;

  return (
    <div
      className={`tx-banner tx-${status}`}
      role={status === "error" ? "alert" : "status"}
      aria-live="polite"
    >
      <div className="tx-banner-content">
        <div className="tx-banner-title">
          {status === "signing" && "⏳ Đang chờ xác nhận trong MetaMask..."}
          {status === "pending" && "⛏ Giao dịch đang được xác nhận trên blockchain..."}
          {status === "success" && "✅ Giao dịch đã xác nhận thành công"}
          {status === "error" && "⚠️ Giao dịch không thành công"}
        </div>
        {label && <div className="tx-banner-desc">{label}</div>}
        {error && <div className="tx-banner-error">{error}</div>}
        {hash && (
          <div className="tx-banner-hash">
            TxHash: <code>{hash}</code>
          </div>
        )}
      </div>

      {(status === "success" || status === "error") && onDismiss && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onDismiss}
          aria-label="Đóng thông báo giao dịch"
        >
          Đóng
        </button>
      )}
    </div>
  );
}
