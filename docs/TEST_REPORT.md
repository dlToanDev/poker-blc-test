# BÁO CÁO KẾT QUẢ KIỂM THỬ THỰC TẾ — POKER MINI DAPP

## 1. Thông tin môi trường kiểm thử

- **Ngày chạy kiểm thử cuối:** 21/12/2026
- **Hệ điều hành:** Linux
- **Node.js / npm:** `v22.23.3` / `10.9.9`
- **Trình biên dịch Solidity:** `0.8.24` (optimizer enabled, `runs: 200`, EVM target: `paris`)
- **Framework kiểm thử:**
  - Smart Contract: Hardhat `2.22.19` + `@nomicfoundation/hardhat-toolbox 5.0.0` (Mocha/Chai + Network Helpers)
  - Frontend: Vitest `3.2.7` + ESLint `9.x` + Vite `6.4.6`

---

## 2. Tổng hợp kết quả chạy tự động

| Hạng mục | Lệnh thực thi | Kết quả | Thời gian |
|---|---|---|---|
| Biên dịch Smart Contract | `npm run compile` | **PASS** (3 file Solidity biên dịch sạch) | < 2s |
| Unit Test Smart Contract | `npm test` | **35 passing, 0 failing, 0 skipped** | ~10s |
| Deploy Local Node | `npm run deploy:local` | **PASS** (`0x5FbDB2315678afecb367f032d93F642f64180aa3`) | < 2s |
| Demo CLI 4 người trên Local Node | `npm run demo:local` | **PASS** (ván 4 người hoàn tất + từ chối người thứ 5) | < 2s |
| Unit Test Logic Frontend | `cd frontend && npm test` | **9 passing, 0 failing, 0 skipped** | 529ms |
| Lint Frontend | `cd frontend && npm run lint` | **PASS** (0 errors, 0 warnings) | < 1s |
| Build Production Frontend | `cd frontend && npm run build` | **PASS** (`dist/` tạo thành công) | 1.66s |
| HTTP Smoke Check (`vite preview`) | `curl http://127.0.0.1:4173/` | **PASS** (HTTP `200`) | < 2s |

---

## 3. Chi tiết đối chiếu ma trận kiểm thử (T01–T40)

### 3.1. Kiểm thử Smart Contract tự động (`npm test` — 35/35 PASS)

| Mã | Nội dung kiểm thử | File test | Trạng thái |
|---|---|---|---|
| T01 | Đăng ký lần đầu nhận 1.000 điểm, `registered = true`, emit `PlayerRegistered` | `test/Poker.registration.test.js` | PASS |
| T02 | Đăng ký lần 2 bị revert `AlreadyRegistered`, số dư giữ nguyên | `test/Poker.registration.test.js` | PASS |
| T03 | Ví chưa đăng ký gọi `createRoom`/`joinRoom` bị revert `PlayerNotRegistered` | `test/Poker.registration.test.js` | PASS |
| T04 | Tạo phòng ID > 0, 1 ghế, pot = 10, balance host = 990 | `test/Poker.rooms.test.js` | PASS |
| T05 | Join đủ 4 người, `playerCount = 4`, `pot = 40` | `test/Poker.rooms.test.js` | PASS |
| T06 | Người thứ 5 join bị revert `RoomFull` | `test/Poker.rooms.test.js` | PASS |
| T07 | Ví đang có `activeRoom` tạo/join phòng khác bị revert `AlreadyInRoom` | `test/Poker.rooms.test.js` | PASS |
| T08 | Hết điểm (0 điểm qua luồng chơi thật, không admin mint) bị revert `InsufficientPoints` | `test/Poker.game.test.js` | PASS |
| T09 | Người ngoài không được `startGame`, `leaveRoom`, `cancelWaiting`, `commitSeed`, `revealSeed` | `Poker.rooms.test.js`, `Poker.game.test.js` | PASS |
| T10 | Host `startGame` khi mới có 1 người bị revert `NotEnoughPlayers` | `test/Poker.rooms.test.js` | PASS |
| T11 | `startGame` với 2, 3 và 4 người chuyển sang `Committing` và đặt `deadline` | `test/Poker.rooms.test.js` | PASS |
| T12 | Không cho `joinRoom`, `leaveRoom`, `cancelWaiting` sau khi đã `startGame` | `test/Poker.rooms.test.js` | PASS |
| T13 | Người thường rời Waiting: hoàn 10 điểm, dồn ghế liên tục, giảm pot, `activeRoom = 0` | `test/Poker.rooms.test.js` | PASS |
| T14 | Host hủy Waiting: hoàn 10 điểm cho cả phòng, `Cancelled` (`HostCancelled`) | `test/Poker.rooms.test.js` | PASS |
| T15 | Room ID = 0 hoặc `> roomCount` bị revert `RoomNotFound`, không tạo phòng giả | `test/Poker.rooms.test.js` | PASS |
| T16 | Commit trước start, `commitment = 0`, commit lặp đều bị revert | `test/Poker.game.test.js` | PASS |
| T17 | Người cuối cùng Commit tự chuyển `Revealing` và cập nhật `deadline` mới | `test/Poker.game.test.js` | PASS |
| T18 | Reveal sớm hoặc sai secret bị revert (`InvalidState` / `InvalidSecret`) | `test/Poker.game.test.js` | PASS |
| T19 | Reveal lặp lại bị revert `AlreadyRevealed` | `test/Poker.game.test.js` | PASS |
| T20 | Hash `AbiCoder` JS khớp tuyệt đối với `Poker.computeCommitment` Solidity | `Poker.game.test.js` & `commitment.test.js` | PASS |
| T21 | Showdown 2, 3, 4 người: mỗi người 3 lá, ID `0..51`, không lá nào trùng | `test/Poker.game.test.js` | PASS |
| T22 | Xếp hạng đủ 6 loại bài, `A-2-3` là sảnh thấp nhất, `K-A-2` không phải sảnh | `test/Poker.hand.test.js` | PASS |
| T23 | So sánh tie-break đôi+kicker, thùng, bài cao, bộ ba, sảnh chính xác | `test/Poker.hand.test.js` | PASS |
| T24 | Cùng hạng và rank nhưng khác chất/thứ tự lá bài có điểm bằng nhau | `test/Poker.hand.test.js` | PASS |
| T25 | Một người thắng nhận toàn bộ pot, số dư & `Finished` chuẩn xác | `test/Poker.game.test.js` | PASS |
| T26 | Hòa 2 người (20→10/10), hòa 2/3 người (30→15/15) on-chain & chia dư 40/3→14/13/13 | `Poker.game.test.js` & `Poker.hand.test.js` | PASS |
| T27 | Phòng đã `Finished`/`Cancelled` không thể kết thúc hay nhận thưởng lần 2 | `test/Poker.game.test.js` | PASS |
| T28 | Phòng Waiting hết hạn: bất kỳ ai gọi `cancelWaiting` đều hoàn đủ 10 điểm cho tất cả | `test/Poker.rooms.test.js` | PASS |
| T29 | Commit timeout: 3/4 người commit chia pot `40 → 14/13/13`; 0 người commit hoàn tất cả | `test/Poker.timeout.test.js` | PASS |
| T30 | Reveal timeout: 2/3 người reveal chia pot `30 → 15/15`; 0 người reveal hoàn tất cả | `test/Poker.timeout.test.js` | PASS |
| T31 | `claimTimeout` trước deadline bị revert `DeadlineNotReached` | `test/Poker.timeout.test.js` | PASS |
| T32 | `commitSeed`/`revealSeed` tại hoặc sau deadline bị revert `DeadlinePassed` | `test/Poker.timeout.test.js` | PASS |
| T33 | Hai phòng chạy song song không lẫn ghế, secret, pot hay lịch sử | `test/Poker.game.test.js` | PASS |
| T34 | Sau khi phòng kết thúc/hủy, chơi phòng mới vẫn giữ nguyên lịch sử phòng cũ | `test/Poker.game.test.js` | PASS |
| T35 | Phân trang `getRooms(offset, limit)` kiểm tra `limit 1..20`, trả rỗng cuối danh sách | `test/Poker.rooms.test.js` | PASS |
| T36 | Bất biến tổng điểm (`sum(balance) + sum(pot) == 1000 * N`) giữ đúng qua mọi luồng | `test/Poker.game.test.js` | PASS |
| T37 | Secret cam kết cho phòng/ví khác không thể reveal cho phòng hoặc ví này | `test/Poker.game.test.js` | PASS |

### 3.2. Kiểm thử Frontend (`cd frontend && npm test` — 9/9 PASS) & Lưu ý UI thủ công

| Mã | Nội dung kiểm thử | Phương thức kiểm chứng | Trạng thái |
|---|---|---|---|
| T38 | Ánh xạ lỗi từ chối MetaMask (code `4001`/`ACTION_REJECTED`), lỗi RPC, lỗi Custom Error Solidity | Unit test `errors.test.js` + code review `useWallet.js` & `TxStatus.jsx` | **PASS (logic)** / *Chưa test click trình duyệt thật* |
| T39 | Đồng bộ nhiều trình duyệt qua contract events + polling 2.5s | Code review `usePokerRoom.js` & `Lobby.jsx` + `vite preview` HTTP 200 | *Cần kiểm thử thủ công trên 2–4 profile MetaMask* |
| T40 | Tách biệt secret `localStorage` theo `(chainId, contract, roomId, account)` khi đổi ví/phòng | Unit test `commitment.test.js` (PASS) + reset state trong `Room.jsx`/`Lobby.jsx` | **PASS (logic)** / *Cần kiểm thử thủ công với MetaMask* |

> **Ghi nhận trung thực về giới hạn môi trường kiểm thử:** Môi trường chạy dòng lệnh Linux hiện tại không có trình duyệt đồ họa kèm tiện ích mở rộng MetaMask để thực hiện thao tác click ký giao dịch trên 2–4 Browser Profile thật (T38–T40 ở mức tương tác trình duyệt trực tiếp). Toàn bộ lớp hợp đồng, giao dịch local node 4 người, logic frontend (`cardUtils`, `commitment`, `errors`), lint và production build đã được kiểm thử thực tế 100%; hướng dẫn thực nghiệm MetaMask thủ công được cung cấp chi tiết tại `docs/DEMO_GUIDE.md`.

---

## 4. Kết quả thực nghiệm Demo CLI 4 người trên Hardhat Local

Lệnh đã chạy: `npm run deploy:local && npm run demo:local` trên Hardhat node (`http://127.0.0.1:8545`, chainId `31337`).

- **Địa chỉ hợp đồng:** `0x5FbDB2315678afecb367f032d93F642f64180aa3`
- **TxHash Deploy:** `0xf4d87ad9a2098907a208f8dd5eb3731f120af5b4dec1246980ec050ba64335e56`
- **Kiểm chứng người thứ 5 (`0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65`):** Bị từ chối với lỗi `RoomFull` ✓
- **Phòng #1 — Pot = 40 điểm — Kết quả Showdown thực tế:**

| Ghế | Người chơi | Địa chỉ ví | 3 lá bài | Loại bài | Điểm bài | Payout | Số dư trước → sau |
|---:|---|---|---|---|---:|---:|---|
| 1 | A (Host) | `0xf39F...2266` | `4♥ A♥ K♦` | Bài cao (High Card) | 3349 | +0 | 1000 → 990 |
| 2 | B | `0x7099...79C8` | `2♠ K♥ 4♦` | Bài cao (High Card) | 2987 | +0 | 1000 → 990 |
| 3 | C | `0x3C44...93BC` | `8♠ 10♦ 3♠` | Bài cao (High Card) | 2373 | +0 | 1000 → 990 |
| 4 | **D (Thắng)** | `0x90F7...b906` | **`8♥ 6♣ 7♦`** | **Sảnh (Straight)** | **11925** | **+40** | **1000 → 1030** |

- **Kiểm tra hậu điều kiện:**
  - Số lá bài duy nhất đã chia: `12/12` (không trùng).
  - Tổng payout đã phân phối: `40/40 điểm`.
  - Pot còn khóa trong phòng: `0 điểm`.
  - Tổng số dư 4 người sau ván: `990 + 990 + 990 + 1030 = 4000 điểm` (bảo toàn 100%).
