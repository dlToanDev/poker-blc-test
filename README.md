# ♠ POKERSOL — Game Bài Poker Mini Phi Tập Trung (Web3 DApp)

**PokerSol** là ứng dụng Web3 phi tập trung cho trò chơi **Poker Mini 3 lá (2–4 người chơi/bàn)** xây dựng bằng **Solidity + Hardhat + React + Ethers.js v6 + MetaMask**. Toàn bộ luật chơi, số dư điểm mô phỏng, cơ chế cam kết ngẫu nhiên **Commit–Reveal**, chia bài 52 lá không trùng bằng **Fisher–Yates**, chấm điểm và trả thưởng đều chạy tự động on-chain — **không cần server backend hay cơ sở dữ liệu tập trung**.

> **Phạm vi học tập:** Dự án phục vụ đồ án kết thúc học phần Blockchain, chỉ sử dụng **điểm ảo mô phỏng** (không nạp/rút, không tiền thật, không triển khai mainnet).

---

## 1. Mô tả sản phẩm

### 1.1. Trải nghiệm người dùng & Giao diện
- **Sảnh chơi (Lobby) phong cách Luxury Poker + Web3:**
  - Hero Banner tích hợp **video nền động** (`/assets/hero-ambient.mp4`), hiển thị thông số hợp đồng on-chain trực tiếp (địa chỉ `Poker.sol` có nút Copy, Chain ID `31337`, cược cố định `10 pts`, số bàn đang mở).
  - Bố cục 2 cột trực quan: danh sách bàn chơi thời gian thực (có 4 ô ghế hiển thị trống/đầy, lọc theo trạng thái, vào bàn nhanh theo ID) kết hợp thanh bên gồm **Hồ sơ Ví Web3**, **Bảng Xếp Hạng 6 Bộ Bài 3 Lá** và **Sơ đồ Commit–Reveal**.
  - Hỗ trợ chế độ **chỉ đọc (Read-only RPC)** để xem danh sách bàn và lịch sử ngay cả trước khi kết nối ví MetaMask.
- **Bàn Poker 2D chân thực:**
  - Mặt bàn phủ chất liệu nỉ xanh (`/assets/felt-texture.jpg`), viền gỗ óc chó, đường kẻ cược vàng đồng, nút Dealer (`D`) trên chủ bàn, 4 vị trí ghế cố định.
  - Mặt lưng lá bài họa tiết Art Deco vàng đồng (`/assets/card-back.jpg`), hiệu ứng xòe quạt 3 lá và lật bài khi Showdown.
  - Thanh tiến trình 4 bước (`01 Phòng chờ → 02 Commit Hash → 03 Reveal Secret → 04 Showdown`) cùng đồng hồ đếm ngược đồng bộ trực tiếp theo `block.timestamp`.
- **Lịch sử ván đấu on-chain:** Đọc trực tiếp từ Smart Contract các phòng đã Showdown hoặc đã hủy/timeout, hỗ trợ lọc chỉ các ván ví của bạn tham gia.

### 1.2. Luật chơi Poker Mini 3 lá
- **Tài khoản & Điểm:** Mỗi ví đăng ký một lần duy nhất (`register()`) và nhận **1.000 điểm mô phỏng**.
- **Phòng chơi:** Tối thiểu **2 người**, tối đa **4 người** (người thứ 5 bị hợp đồng từ chối `RoomFull`). Mức cược cố định **10 điểm/người/ván** (Pot = 20 / 30 / 40 điểm). Một ví chỉ ngồi tối đa 1 bàn đang hoạt động tại một thời điểm.
- **Xếp hạng 6 loại bộ bài (từ mạnh đến yếu):**

| Hạng | Tên bộ bài | Ví dụ | Quy tắc phá hòa |
|---:|---|---|---|
| **5** | **Thùng phá sảnh** (Straight Flush) | `Q♠ K♠ A♠` | Lá cao nhất của sảnh |
| **4** | **Bộ ba** (Three of a Kind) | `K♠ K♥ K♦` | Giá trị bộ ba |
| **3** | **Sảnh** (Straight) | `7♠ 8♥ 9♣` | Lá cao nhất (`A-2-3` có high = `3`, `Q-K-A` = `14`; `K-A-2` không phải sảnh) |
| **2** | **Thùng** (Flush) | `2♥ 6♥ J♥` | So từng lá từ cao xuống thấp |
| **1** | **Một đôi** (Pair) | `A♠ A♦ K♣` | Giá trị đôi, sau đó lá lẻ (kicker) |
| **0** | **Bài cao** (High Card) | `3♠ 7♥ Q♣` | So từng lá từ cao xuống thấp |

- **Các chất (`♠ ♥ ♦ ♣`) ngang nhau.** Nếu nhiều người đồng hạng nhất, pot chia đều nguyên; phần dư từng điểm được chia lần lượt theo thứ tự ghế (ví dụ pot `40` cho 3 người hòa → `14 / 13 / 13`, bảo toàn 100% điểm).
- **An toàn Timeout:**
  - Chờ phòng (`WAITING_TIMEOUT`): **10 phút** — hết hạn bất kỳ ai cũng có thể hủy hoàn điểm cho cả bàn.
  - Giai đoạn Commit (`COMMIT_TIMEOUT`): **3 phút** — hết hạn những người đã Commit chia toàn bộ pot (nếu không ai Commit thì hoàn cho tất cả).
  - Giai đoạn Reveal (`REVEAL_TIMEOUT`): **3 phút** — hết hạn những người đã Reveal chia toàn bộ pot (nếu không ai Reveal thì hoàn cho tất cả).

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ / Phiên bản |
|---|---|
| Runtime | Node.js `v22.23.3` (khuyến nghị Node LTS 20/22), npm `10.9.9` |
| Smart Contract | Solidity `0.8.24` (`pragma ^0.8.20`, optimizer 200 runs) |
| Blockchain Local | Hardhat `^2.22.19`, `@nomicfoundation/hardhat-toolbox ^5.0.0`, Ethers.js `v6` |
| Frontend | React `^18.3.1`, Vite `^6.1.0`, Ethers.js `^6.13.5`, CSS thuần + SVG + MP4/JPG assets |
| Kiểm thử & Lint | Hardhat + Mocha/Chai (35 tests), Vitest `^3.0.5` (9 tests), ESLint `^9.19.0` |
| Mạng mặc định | PokerSol Local (Hardhat) — Chain ID `31338`, RPC `http://127.0.0.1:8546` |

---

## 3. Yêu cầu chuẩn bị trước khi cài đặt

1. **Node.js** phiên bản `18.x`, `20.x` hoặc `22.x` và `npm`. Kiểm tra bằng lệnh:
   ```bash
   node -v && npm -v
   ```
2. **Trình duyệt Chrome / Edge / Brave** đã cài tiện ích mở rộng **MetaMask** (tải tại `https://metamask.io/download/`).
3. *(Để chơi thử nhiều người)*: Mở **2 đến 4 Browser Profile độc lập** trên trình duyệt, mỗi profile cài MetaMask riêng (không dùng 2 tab trong cùng 1 profile vì chúng chia sẻ chung 1 ví).

---

## 4. Hướng dẫn cài đặt & khởi chạy (Từng bước)

### Bước 1: Cài đặt thư viện (cả gốc và frontend)

```bash
# Tại thư mục gốc dự án decentralized-poker/
npm install

# Cài đặt thư viện cho giao diện React/Vite
cd frontend
npm install
cd ..
```

### Bước 2: Biên dịch hợp đồng & chạy kiểm thử (tùy chọn để xác nhận môi trường)

```bash
# Biên dịch Solidity và chạy 35 unit test hợp đồng
npm run compile
npm test

# Chạy 9 unit test logic frontend, kiểm tra ESLint và build
cd frontend
npm test
npm run lint
npm run build
cd ..
```

### Bước 3: Chạy dự án local (Mở 3 cửa sổ Terminal riêng)

**Terminal 1 — Khởi chạy mạng Blockchain Hardhat Local:**
```bash
npm run node
```
- Giữ nguyên cửa sổ này suốt quá trình sử dụng.
- Terminal sẽ in ra **20 tài khoản thử nghiệm local** (mỗi ví có sẵn `10.000 ETH` test để trả phí gas mô phỏng).

**Terminal 2 — Deploy Smart Contract lên Local Node:**
```bash
npm run deploy:local
```
- Lệnh này deploy `contracts/Poker.sol` lên `http://127.0.0.1:8546` và tự động xuất địa chỉ contract + ABI vào `frontend/src/deployment/local.json`.
- *(Tùy chọn)* Bạn có thể chạy thử ngay 1 ván 4 người tự động qua dòng lệnh để kiểm tra hợp đồng:
  ```bash
  npm run demo:local
  ```

**Terminal 3 — Khởi chạy giao diện Web DApp:**
```bash
cd frontend
npm run dev
```
- Mở trình duyệt truy cập đường dẫn hiển thị trên terminal (mặc định **`http://localhost:5173`**).

---

## 5. Hướng dẫn cấu hình ví MetaMask

### 5.1. Thêm mạng PokerSol Local vào MetaMask
Bạn có thể bấm trực tiếp nút **"Đổi mạng Local"** trên giao diện web sau khi kết nối ví, hoặc thêm thủ công trong MetaMask → *Add a custom network*:
- **Network Name:** `PokerSol Local`
- **New RPC URL:** `http://127.0.0.1:8546`
- **Chain ID:** `31338`
- **Currency Symbol:** `ETH` *(ETH giả lập cho mạng local, không phải tiền thật và không phải điểm cược)*

### 5.2. Import tài khoản test local
1. Mở MetaMask → chọn biểu tượng tài khoản → **Add account or hardware wallet → Import account**.
2. Dán Private Key của **Account #0** (từ cửa sổ Terminal 1 `npm run node`) vào Profile trình duyệt 1.
3. Làm tương tự với **Account #1** (Profile 2), **Account #2** (Profile 3), **Account #3** (Profile 4).

> ⚠️ **Cảnh báo an toàn:** Private key từ Hardhat node là khóa công khai chỉ dùng cho mạng test trên máy cá nhân. **Tuyệt đối không** chuyển tiền thật vào các ví này và **không** nhập seed phrase/private key ví thật của bạn.

---

## 6. Hướng dẫn sử dụng (Chơi 1 ván hoàn chỉnh)

1. **Kết nối ví:** Mở `http://localhost:5173` ở mỗi Browser Profile → bấm **Kết nối ví** và xác nhận trên MetaMask.
2. **Đăng ký nhận điểm:** Bấm **Đăng ký — Nhận 1.000 điểm** và ký giao dịch. Số dư hiển thị `1.000 pts`.
3. **Tạo bàn & Tham gia:**
   - **Người chơi A (Chủ bàn):** Bấm **+ Mở bàn mới (10 điểm)** → bàn mới được tạo (ví dụ Bàn `#1`), số dư còn `990 pts`, Pot = `10 điểm`.
   - **Người chơi B (và C, D):** Thấy Bàn `#1` hiện ở Sảnh → bấm **Vào bàn (10đ)** hoặc nhập số `1` vào ô **Vào nhanh**.
4. **Bắt đầu ván:** Khi có từ 2 đến 4 người trên bàn, Chủ bàn A bấm **Bắt đầu ván**. Bàn chuyển sang bước **02 Commit Hash**.
5. **Giai đoạn Commit:** Từng người bấm **Tạo secret & Gửi cam kết (Commit)** và ký giao dịch. Trình duyệt tự sinh secret 32-byte và lưu cục bộ trong `localStorage` (có nút **Sao lưu secret cục bộ** nếu cần). Khi người cuối cùng Commit xong, bàn tự động chuyển sang bước **03 Reveal Secret**.
6. **Giai đoạn Reveal & Lật bài:** Từng người bấm **Lật bài / Công khai secret (Reveal)**. Ngay khi người cuối cùng Reveal thành công, Smart Contract tự chia 3 lá/người không trùng, hiển thị bộ bài, công bố người thắng/hòa và cộng thẳng điểm Pot vào số dư!
7. **Xem lại lịch sử:** Chuyển sang tab **Lịch sử on-chain** trên thanh điều hướng để kiểm tra mọi ván đã hoàn thành hoặc đã hủy.

---

## 7. Xử lý sự cố thường gặp (Troubleshooting)

| Vấn đề | Nguyên nhân | Cách khắc phục |
|---|---|---|
| **Lỗi `nonce` / giao dịch treo sau khi bật lại `npm run node`** | Hardhat local reset về block 0 nhưng MetaMask vẫn lưu cache nonce cũ | Vào MetaMask → **Settings → Advanced → Clear activity tab data**, sau đó tải lại trang |
| **Báo "Chưa tìm thấy Smart Contract tại 0x..."** | Chưa chạy `npm run deploy:local` sau khi khởi động lại `npm run node` | Chạy lại `npm run deploy:local` ở Terminal 2 rồi refresh trình duyệt |
| **Mở 2 tab nhưng dùng chung 1 ví** | MetaMask chia sẻ 1 tài khoản đang chọn cho tất cả tab trong cùng Browser Profile | Mở thêm Browser Profile độc lập (hoặc cửa sổ trình duyệt khác) cho từng người chơi |
| **Mất secret khi sang bước Reveal** | Đã xóa `localStorage`/cookie trình duyệt sau khi Commit | Dán secret đã sao lưu vào ô khôi phục trong bàn chơi; nếu không có bản sao lưu, chờ hết giờ để bàn xử lý `claimTimeout` |
| **Ví đang khóa / không hiện mạng** | MetaMask bị khóa sau thời gian không dùng | Mở khóa MetaMask rồi bấm lại **Kết nối ví** |

### Reset sạch toàn bộ dữ liệu local để demo lại từ đầu
1. Dừng Terminal 1 (`Ctrl + C`) và chạy lại `npm run node`.
2. Ở Terminal 2, chạy lại `npm run deploy:local`.
3. Xóa cache nonce trong MetaMask (**Clear activity tab data**) ở các profile đã dùng.
4. Refresh (`Ctrl + Shift + R`) trình duyệt.

---

## 8. Cấu trúc thư mục dự án

```text
decentralized-poker/
├── contracts/
│   ├── Poker.sol                    # Hợp đồng chính: người chơi, phòng, Commit-Reveal, timeout
│   ├── libraries/PokerHand.sol      # Thư viện thuần: mã hóa 0..51, Fisher-Yates, chấm bài, chia pot
│   └── test/PokerHandHarness.sol    # Harness chỉ dùng trong unit test
├── test/                            # 5 bộ kiểm thử Hardhat (35 test cases T01–T37)
├── scripts/
│   ├── deploy.js                    # Deploy lên Hardhat local & xuất frontend/src/deployment/local.json
│   └── demo.js                      # Kịch bản CLI chạy tự động ván 4 người + kiểm chứng người thứ 5
├── frontend/
│   ├── public/assets/               # Video nền MP4, ảnh bàn Poker, mặt lưng bài, chất liệu nỉ xanh
│   ├── src/
│   │   ├── components/              # WalletHeader, RoomCard, PokerTable, PlayerSeat, PlayingCard, TxStatus
│   │   ├── pages/                   # Lobby, Room, History
│   │   ├── hooks/                   # useWallet, usePokerRoom
│   │   ├── lib/                     # pokerContract, commitment, cardUtils, errors + __tests__/
│   │   └── deployment/local.json    # Tự sinh bởi `npm run deploy:local`
│   └── package.json
├── docs/
│   ├── ARCHITECTURE.md              # Kiến trúc, mô hình dữ liệu, state machine & thuật toán
│   ├── CONTRACT_API.md              # Chi tiết hàm, struct, events & custom errors
│   ├── TEST_REPORT.md               # Báo cáo kết quả kiểm thử thực tế
│   └── DEMO_GUIDE.md                # Kịch bản thuyết trình 5 phút & bộ câu hỏi bảo vệ
├── IMPLEMENTATION_PLAN.md
├── PROGRESS.md
└── README.md
```

---

## 9. Tài liệu chi tiết kèm theo

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Kiến trúc hệ thống, sơ đồ trạng thái và giải thích thuật toán.
- [docs/CONTRACT_API.md](./docs/CONTRACT_API.md) — Tài liệu đầy đủ API của `Poker.sol`.
- [docs/TEST_REPORT.md](./docs/TEST_REPORT.md) — Kết quả chạy kiểm thử tự động & thực nghiệm thực tế.
- [docs/DEMO_GUIDE.md](./docs/DEMO_GUIDE.md) — Kịch bản trình diễn 5 phút & 10 câu hỏi bảo vệ thường gặp.
