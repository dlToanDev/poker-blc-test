# KẾ HOẠCH TRIỂN KHAI — POKER MINI DAPP

Tài liệu này trình bày kế hoạch triển khai chi tiết cho dự án **Decentralized Poker Mini DApp** dựa trên đặc tả tại `POKER_DAPP_PROJECT_SPEC.md`.

## 1. Hiện trạng repository và môi trường

- Thư mục làm việc: `/home/sotatek/toan/code/decentralized-poker`
- File hiện có: `POKER_DAPP_PROJECT_SPEC.md`
- Môi trường kiểm tra thực tế:
  - Node.js: `v22.23.3`
  - npm: `10.9.9`
  - OS: Linux

## 2. Stack công nghệ và quyết định thiết kế

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Smart Contract | Solidity `0.8.24` (`pragma ^0.8.20`) | Ổn định, tương thích tốt với Hardhat 2.22+ và EVM local `paris`/`cancun` |
| Toolchain Blockchain | Hardhat `2.22.x` + `@nomicfoundation/hardhat-toolbox` `5.x` + Ethers.js `v6` | Chuẩn mực, không trộn major version, tích hợp sẵn Mocha/Chai/Network Helpers |
| Frontend | React `18` + Vite `6` + Ethers.js `v6` | Gọn nhẹ, build nhanh, đồng bộ Ethers v6 với backend script |
| Styling | CSS thuần (`styles.css` + CSS variables + SVG bài & bàn Poker 2D) | Tránh xung đột phiên bản Tailwind, tùy biến bàn nỉ và lá bài sắc nét, dễ đọc |
| Kiểm thử Frontend | Vitest + ESLint | Kiểm tra logic `commitment.js`, `cardUtils.js`, `errors.js` và chất lượng mã nguồn |
| Mạng mặc định | Hardhat Local (`chainId: 31337`, `http://127.0.0.1:8545`) | Đúng yêu cầu đặc tả, chạy 100% local |

### Các quyết định kỹ thuật chính

1. **Tách thư viện đánh giá bài**: `contracts/libraries/PokerHand.sol` xử lý mã hóa lá bài (0–51), đánh giá 6 hạng bài 3 lá (Straight Flush → High Card, gồm sảnh A-2-3 và không tính K-A-2) và tính điểm cơ số 15.
2. **Test harness tách riêng**: Tạo `contracts/test/PokerHandHarness.sol` chỉ dùng trong unit test để kiểm tra trực tiếp `PokerHand` (mọi tổ hợp bài và tie-break) mà **không** thêm bất kỳ hàm ép bài hay admin nào vào `contracts/Poker.sol`.
3. **Timeout constants**:
   - `WAITING_TIMEOUT = 10 minutes` (600s)
   - `COMMIT_TIMEOUT = 3 minutes` (180s)
   - `REVEAL_TIMEOUT = 3 minutes` (180s)
   - Kiểm thử timeout dùng `@nomicfoundation/hardhat-network-helpers` (`time.increase`, `time.increaseTo`).
4. **Tính nhất quán điểm số (Accounting)**:
   - `Room` lưu cả `pot` (số điểm đang khóa, về `0` sau khi thanh toán/hủy) và `totalPot` (snapshot pot trước khi giải phóng để UI lịch sử vẫn hiển thị 20/30/40).
   - Bảo toàn tổng điểm bất biến: `sum(player.balance) + sum(activeRoom.pot) == 1000 * registeredCount`.
5. **Commit–Reveal & Secret Storage**:
   - Commitment dùng `keccak256(abi.encode(block.chainid, address(this), roomId, player, secret))`.
   - Frontend sinh 32 bytes bằng `crypto.getRandomValues`, lưu theo key `poker_secret:<chainId>:<contractAddress>:<roomId>:<playerAddress>` (lowercase) trước khi gửi tx commit, hỗ trợ sao lưu thủ công và xóa sau khi phòng kết thúc/hủy on-chain.
6. **Đồng bộ nhiều ví**:
   - Kết hợp đọc lại ngay sau `tx.wait()`, lắng nghe sự kiện contract và polling nhẹ mỗi 2.5 giây có kiểm soát `requestId` để tránh race condition khi đổi ví/phòng.

## 3. Lộ trình triển khai theo 10 giai đoạn (Mục 11)

- **Giai đoạn 0 — Khảo sát**: Kiểm tra môi trường, tạo `IMPLEMENTATION_PLAN.md`, `PROGRESS.md`.
- **Giai đoạn 1 — Khởi tạo**: Khởi tạo root Hardhat project, `hardhat.config.js`, `package.json`, `.gitignore`, frontend React/Vite skeleton. Kiểm tra `npm run compile` và `cd frontend && npm run build`.
- **Giai đoạn 2 — Smart contract cơ bản**: Xây dựng `contracts/Poker.sol` phần đăng ký, tạo/tham gia/rời/hủy/bắt đầu phòng, getters, pagination, custom errors, events. Viết và chạy pass `Poker.registration.test.js`, `Poker.rooms.test.js` (T01–T15).
- **Giai đoạn 3 — Thuật toán bài**: Xây dựng `contracts/libraries/PokerHand.sol` (encoding, evaluator, tie-break) và `contracts/test/PokerHandHarness.sol`. Viết và chạy pass `Poker.hand.test.js` (T22–T24 và kiểm tra tính hợp lệ đầu vào).
- **Giai đoạn 4 — Hoàn thiện ván**: Hoàn thiện `commitSeed`, `revealSeed`, Fisher–Yates deal, `_settleShowdown`, chia pot có dư theo ghế, `claimTimeout`, giải phóng `activeRoom`, thống kê `gamesPlayed`/`gamesWon`. Viết và chạy pass `Poker.game.test.js`, `Poker.timeout.test.js` (T16–T37 + bất biến điểm, kể cả T08 bằng luồng chơi thật không admin mint).
- **Giai đoạn 5 — Deploy & Demo CLI**: Viết `scripts/deploy.js` (xuất `frontend/src/deployment/local.json` gồm `chainId`, `address`, `abi`, `deployedAt`) và `scripts/demo.js` (mô phỏng ván 4 người hoàn chỉnh trên local node, xác minh chain local). Chạy kiểm chứng trực tiếp trên `hardhat node`.
- **Giai đoạn 6 — Frontend Lobby**: Xây dựng `useWallet.js`, `pokerContract.js`, `commitment.js`, `cardUtils.js`, `errors.js`, `WalletHeader.jsx`, `RoomCard.jsx`, `TxStatus.jsx`, `Lobby.jsx`. Kết nối MetaMask thật, kiểm tra mạng/contract, đăng ký, tạo/join phòng, phân trang, tự nhận diện active room.
- **Giai đoạn 7 — Frontend Game**: Xây dựng `usePokerRoom.js`, `PlayingCard.jsx`, `PlayerSeat.jsx`, `PokerTable.jsx`, `Room.jsx`. Hỗ trợ đầy đủ Waiting → Committing → Revealing → Finished/Cancelled, đồng bộ countdown theo block timestamp, sao lưu/kiểm tra secret localStorage, xử lý timeout.
- **Giai đoạn 8 — Hoàn thiện Frontend**: Xây dựng `History.jsx`, hoàn thiện responsive desktop/mobile, accessibility, xử lý lỗi MetaMask/reject/sai mạng/đổi ví/reload, viết unit test Vitest cho logic frontend (`commitment`, `cardUtils`, `errors`) và kiểm tra build/lint/test.
- **Giai đoạn 9 — QA & Tài liệu**: Chạy lại toàn bộ test hợp đồng, test frontend, build, lint, deploy + demo CLI trên local node; viết đầy đủ `README.md`, `docs/ARCHITECTURE.md`, `docs/CONTRACT_API.md`, `docs/TEST_REPORT.md`, `docs/DEMO_GUIDE.md`; chốt `PROGRESS.md`.

## 4. Rủi ro & Giới hạn đã nhận diện

- Môi trường chạy CLI Linux không có trình duyệt kèm extension MetaMask để tự động click ký giao dịch 4 profile MetaMask thật — sẽ kiểm thử toàn diện hợp đồng bằng Hardhat tests, demo CLI 4 người trên local node thật, unit test logic frontend bằng Vitest, kiểm tra build/lint và chạy thử Vite dev server; phần thao tác UI với MetaMask thật sẽ được hướng dẫn chi tiết trong `docs/DEMO_GUIDE.md` và ghi trung thực trạng thái kiểm thử trong `docs/TEST_REPORT.md`.
