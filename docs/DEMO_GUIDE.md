# HƯỚNG DẪN TRÌNH DIỄN (DEMO) & BẢO VỆ ĐỒ ÁN — POKER MINI DAPP

## 1. Chuẩn bị trước buổi trình diễn

### 1.1. Khởi chạy hệ thống local (3 cửa sổ Terminal)
1. **Terminal 1:** `npm run node` (giữ chạy liên tục, để sẵn màn hình xem log giao dịch).
2. **Terminal 2:** `npm run deploy:local` (xuất ABI/địa chỉ sang `frontend/src/deployment/local.json`).
3. **Terminal 3:** `cd frontend && npm run dev` (mở sẵn tại `http://localhost:5173`).

### 1.2. Chuẩn bị 2 đến 4 Browser Profile với MetaMask
- Mở **2 Browser Profile** (tối thiểu) hoặc **4 Browser Profile** (đầy đủ 4 người chơi) độc lập trên Chrome/Edge/Brave.
- Ở mỗi profile:
  - Cài extension MetaMask.
  - Thêm mạng **Hardhat Local**: RPC `http://127.0.0.1:8545`, Chain ID `31337`, Symbol `ETH`.
  - Import 1 tài khoản thử nghiệm khác nhau từ danh sách 20 account mà `npm run node` in ra ở Terminal 1 (Account #0 cho Host A, #1 cho B, #2 cho C, #3 cho D).
  - **Không bao giờ** dùng ví chứa tiền thật.
  - Nếu vừa khởi động lại `npm run node`, nhớ vào MetaMask → *Settings → Advanced → Clear activity tab data* cho từng profile.

---

## 2. Kịch bản trình diễn 5 phút

| Thời lượng | Bước trình diễn | Thao tác thực tế & Điểm cần nhấn mạnh |
|---|---|---|
| **0:00 – 0:40** | Giới thiệu đề tài & kiến trúc | Giới thiệu bài toán Poker Mini 3 lá (2–4 người, điểm ảo mô phỏng), giải thích kiến trúc không có backend server: toàn bộ luật chơi và số dư nằm trong `Poker.sol`. |
| **0:40 – 1:20** | Kết nối ví & Đăng ký | Trên 2 (hoặc 4) profile trình duyệt, bấm **Kết nối MetaMask** → bấm **Đăng ký — nhận 1.000 điểm**. Chỉ ra giao dịch thật trên Terminal 1 và số dư cập nhật `1.000 điểm`. |
| **1:20 – 2:00** | Tạo phòng, Tham gia & Bắt đầu | Profile A bấm **Tạo phòng mới (10 điểm)** → copy ID phòng `#1`, số dư A giảm còn `990`, Pot = `10`. Profile B (và C, D) nhập ID hoặc bấm **Tham gia** → bàn chơi tự đồng bộ ghế và Pot tăng lên `20`/`40`. Profile A bấm **Bắt đầu ván**. |
| **2:00 – 3:00** | Giai đoạn Commit | Giải thích tại sao smart contract không tự sinh số ngẫu nhiên bí mật. Từng người bấm **Tạo secret & Gửi cam kết (Commit)** → chỉ hash được gửi lên chain, secret lưu cục bộ. Khi người cuối cùng commit, phòng tự động chuyển sang **Giai đoạn Reveal**. |
| **3:00 – 4:00** | Giai đoạn Reveal & Showdown | Từng người bấm **Lật bài / Công khai secret (Reveal)**. Khi người cuối cùng Reveal, hợp đồng tự kiểm tra hash, chạy Fisher–Yates chia 3 lá/người không trùng, chấm điểm và trả thưởng ngay trong cùng 1 giao dịch. |
| **4:00 – 4:35** | Kiểm tra kết quả, Lịch sử & CLI | Xem 3 lá bài, loại bài, người thắng, số dư mới trên UI và mở tab **Lịch sử ván**. Chạy nhanh `npm run demo:local` (hoặc `npm test`) ở Terminal 2 để minh họa thêm trường hợp người thứ 5 bị từ chối `RoomFull` và kiểm thử timeout. |
| **4:35 – 5:00** | Tổng kết & Hạn chế | Tóm tắt kiến thức blockchain đã áp dụng (Commit–Reveal, state machine, accounting invariant) và nêu trung thực các giới hạn (dữ liệu công khai sau reveal, rủi ro last revealer, không phải bài tẩy bí mật/tiền thật). |

---

## 3. Bộ câu hỏi bảo vệ thường gặp & Gợi ý trả lời

1. **Tại sao gọi ứng dụng này là phi tập trung (DApp)?**
   - Vì toàn bộ luật chơi, số dư điểm, chia bài và phân phối pot được thực thi tự động bởi smart contract `Poker.sol` trên blockchain, không có máy chủ trung tâm nào có thể can thiệp kết quả. Hardhat local node chỉ đóng vai trò mô phỏng mạng Ethereum trên máy cá nhân phục vụ học tập.

2. **Vai trò của MetaMask là gì? Có phải là cơ sở dữ liệu không?**
   - MetaMask là ví quản lý khóa bí mật và ký giao dịch (ký bằng địa chỉ ví của từng người chơi), đồng thời giúp chọn mạng blockchain. Dữ liệu trò chơi không nằm trong MetaMask mà nằm trong state của smart contract trên blockchain.

3. **`msg.sender` dùng để làm gì trong `Poker.sol`?**
   - Xác định chính xác địa chỉ ví đang gọi hàm để kiểm tra quyền (`NotHost`, `NotMember`, `AlreadyRegistered`), trừ/cộng đúng số dư người gọi và ràng buộc hash cam kết với đúng người gửi.

4. **Vai trò của `mapping`, `struct`, `enum` trong hợp đồng?**
   - `mapping` lưu tra cứu nhanh $O(1)$ cho người chơi (`players`), phòng đang hoạt động (`activeRoom`) và danh sách phòng (`rooms`). `struct` nhóm dữ liệu có cấu trúc (`Player`, `Seat`, `Room`). `enum` (`GameState`, `FinishReason`) tạo máy trạng thái chặt chẽ, ngăn gọi sai hàm ở sai giai đoạn.

5. **Commit–Reveal hoạt động như thế nào?**
   - Ở giai đoạn Commit, mỗi người tự sinh secret 32 byte bằng Web Crypto ở trình duyệt và chỉ gửi mã băm `keccak256(abi.encode(chainId, contract, roomId, player, secret))` lên hợp đồng nên không ai biết trước secret của nhau. Khi tất cả đã gửi hash, giai đoạn Reveal mở ra để mọi người công khai secret gốc; hợp đồng tính lại hash đối chiếu trước khi gộp thành seed chung.

6. **Tại sao không dùng `block.timestamp` để chia bài?**
   - Vì `block.timestamp` dễ bị dự đoán và có thể bị validator/miner điều chỉnh trong biên độ nhỏ. Trong dự án này, `block.timestamp` **chỉ** được dùng để kiểm tra quá hạn (`deadline`) cho cơ chế timeout, tuyệt đối không đưa vào công thức sinh bài.

7. **Làm sao đảm bảo không chia trùng lá bài trong cùng một ván?**
   - Thư viện `PokerHand.sol` khởi tạo mảng 52 phần tử duy nhất `[0..51]` rồi chạy thuật toán hoán vị **Fisher–Yates** lấy ra `3 * playerCount` phần tử đầu tiên. Mỗi phần tử chỉ nằm tại đúng một vị trí nên không thể trùng lặp.

8. **Nếu nhiều người hòa điểm hoặc có người bỏ cuộc giữa chừng thì xử lý ra sao?**
   - Khi hòa: chia nguyên pot cho số người đồng hạng nhất, phần dư từng điểm cộng lần lượt theo thứ tự ghế (ví dụ pot 40 cho 3 người → `14/13/13`), không bao giờ mất điểm.
   - Khi có người không Commit/Reveal kịp thời hạn: sau `deadline`, bất kỳ ai cũng có thể gọi `claimTimeout` để chia toàn bộ pot cho những người làm đúng hạn (hoặc hoàn trả cho tất cả nếu không ai làm) và giải phóng `activeRoom`.

9. **Đây có phải trò Poker bí mật hoàn chỉnh không? Từ khóa `private` trong Solidity có ẩn được bài không?**
   - Không. Đây là phiên bản Poker Mini 3 lá đối chiếu 1 lần công khai kết quả sau Reveal. Trong Solidity, từ khóa `private` chỉ chặn các contract khác gọi trực tiếp chứ **không** mã hóa dữ liệu; mọi storage slot trên blockchain đều có thể đọc công khai qua RPC.

10. **Làm sao kiểm chứng hệ thống không sinh/mất điểm ảo?**
    - Mọi giao dịch thưởng/hoàn đều phát event `Payout`, lưu `seat.payout` on-chain và vượt qua bài kiểm thử bất biến T36: tổng số dư mọi ví đã đăng ký cộng tổng `pot` các phòng đang mở luôn bằng đúng `1.000 × số ví đã đăng ký`.
