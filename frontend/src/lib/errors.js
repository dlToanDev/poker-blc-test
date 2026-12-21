import { Interface } from "ethers";
import deployment from "../deployment/local.json";

const pokerInterface = new Interface(deployment.abi);

const CUSTOM_ERROR_MESSAGES = {
  PlayerNotRegistered: "Ví của bạn chưa đăng ký. Hãy bấm 'Đăng ký nhận 1.000 điểm' trước.",
  AlreadyRegistered: "Ví này đã đăng ký trước đó rồi.",
  InsufficientPoints: "Bạn không đủ 10 điểm để tham gia ván mới.",
  RoomNotFound: "Không tìm thấy phòng với ID này trên blockchain.",
  RoomFull: "Phòng đã đủ tối đa 4 người chơi. Không thể tham gia thêm.",
  AlreadyInRoom: "Bạn đang tham gia một phòng khác. Hãy hoàn thành hoặc rời phòng hiện tại trước.",
  NotMember: "Ví hiện tại không phải là thành viên của phòng này.",
  NotHost: "Chỉ chủ phòng mới có quyền thực hiện thao tác này.",
  HostCannotLeave: "Chủ phòng không thể rời phòng đơn lẻ; hãy dùng nút 'Hủy phòng' để hoàn điểm cho cả phòng.",
  NotEnoughPlayers: "Cần ít nhất 2 người chơi trong phòng mới có thể bắt đầu ván.",
  InvalidState: "Thao tác không hợp lệ ở trạng thái hiện tại của phòng.",
  DeadlinePassed: "Đã quá thời hạn cho giai đoạn này. Hãy dùng 'Xử lý hết hạn'.",
  DeadlineNotReached: "Chưa đến thời hạn timeout, chưa thể xử lý hết hạn.",
  InvalidCommitment: "Hash cam kết không hợp lệ (không được bằng 0).",
  AlreadyCommitted: "Bạn đã gửi cam kết (Commit) cho ván này rồi.",
  NotCommitted: "Bạn chưa gửi cam kết ở giai đoạn Commit.",
  AlreadyRevealed: "Bạn đã công khai secret (Reveal) cho ván này rồi.",
  InvalidSecret: "Secret không khớp với hash cam kết đã gửi trên blockchain.",
  InvalidPagination: "Tham số phân trang danh sách phòng không hợp lệ (limit 1–20).",
  InvalidCard: "Dữ liệu lá bài không hợp lệ.",
  DuplicateCard: "Phát hiện lá bài bị trùng.",
  InvalidPlayerCount: "Số lượng người chơi không hợp lệ (phải từ 2 đến 4).",
  NotYourTurn: "Chưa tới lượt hành động của bạn. Hãy chờ người chơi hiện tại.",
  MustCallOrFold: "Đã có người tố cao hơn — bạn phải Theo cược (Call), Tố tiếp (Raise) hoặc Bỏ bài (Fold).",
  NothingToCall: "Chưa có ai tố thêm trong vòng này — hãy bấm Xem bài (Check) hoặc Tố (Raise).",
  InvalidRaise: "Mức tố thêm phải ít nhất là 10 điểm.",
  RaiseExceedsTableCap: "Mức tố vượt quá số điểm tối đa mà các người chơi còn lại trên bàn có thể theo."
};

function extractRevertData(error) {
  if (!error) return null;
  const candidates = [
    error.data,
    error.error?.data,
    error.info?.error?.data,
    error.info?.error?.data?.data,
    error.receipt?.revertReason
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("0x") && c.length >= 10) {
      return c;
    }
  }
  return null;
}

/**
 * Ánh xạ lỗi giao dịch Ethers v6 / MetaMask / Solidity Custom Error sang tiếng Việt dễ hiểu.
 */
export function parseContractError(error) {
  if (!error) {
    return "Đã xảy ra lỗi không xác định.";
  }

  // Người dùng từ chối ký trên MetaMask
  if (
    error.code === "ACTION_REJECTED" ||
    error.code === 4001 ||
    error.info?.error?.code === 4001
  ) {
    return "Bạn đã từ chối ký giao dịch trên ví MetaMask. Bạn có thể thử lại bất cứ lúc nào.";
  }

  // Mất kết nối / không tìm thấy node local
  if (
    error.code === "NETWORK_ERROR" ||
    error.code === "SERVER_ERROR" ||
    String(error.message || "").includes("Failed to fetch") ||
    String(error.message || "").includes("ECONNREFUSED")
  ) {
    return `Không thể kết nối tới node local (${deployment.rpcUrl || "http://127.0.0.1:8546"}). Hãy kiểm tra lệnh \`npm run node\`.`;
  }

  // Thử giải mã Custom Error từ ABI
  const revertData = extractRevertData(error);
  if (revertData) {
    try {
      const parsed = pokerInterface.parseError(revertData);
      if (parsed?.name && CUSTOM_ERROR_MESSAGES[parsed.name]) {
        return CUSTOM_ERROR_MESSAGES[parsed.name];
      }
      if (parsed?.name) {
        return `Hợp đồng từ chối giao dịch (${parsed.name}).`;
      }
    } catch {
      // Tiếp tục kiểm tra thông điệp văn bản
    }
  }

  // Kiểm tra tên custom error xuất hiện trong chuỗi lỗi
  const rawMsg = String(error.shortMessage || error.reason || error.message || "");
  for (const [errName, vnMsg] of Object.entries(CUSTOM_ERROR_MESSAGES)) {
    if (rawMsg.includes(errName)) {
      return vnMsg;
    }
  }

  // Lỗi gọi hợp đồng không có bytecode hoặc MetaMask cache RPC cũ
  if (rawMsg.includes("missing revert data") || error.code === "CALL_EXCEPTION") {
    return `Không đọc được dữ liệu từ Smart Contract (có thể mạng MetaMask đang trỏ sai RPC \`${deployment.rpcUrl || "http://127.0.0.1:8546"}\` hoặc chưa deploy lại sau khi bật \`npm run node\`). Hãy kiểm tra RPC MetaMask và chạy lại \`npm run deploy:local\`.`;
  }

  // Lỗi BigNumberish khi ví trả về chainId rỗng (ví đang khóa hoặc chưa cấp quyền)
  if (rawMsg.includes("invalid BigNumberish string")) {
    return "Ví MetaMask chưa trả về thông tin mạng (có thể ví đang bị khóa). Hãy mở khóa MetaMask rồi kết nối lại.";
  }

  // Lỗi nonce lệch khi khởi động lại Hardhat local node
  if (rawMsg.toLowerCase().includes("nonce")) {
    return "Lỗi nonce giao dịch (thường gặp khi khởi động lại Hardhat node). Hãy vào MetaMask → Settings → Advanced → Clear activity tab data rồi thử lại.";
  }

  return rawMsg || "Giao dịch thất bại trên blockchain.";
}

export { CUSTOM_ERROR_MESSAGES };
