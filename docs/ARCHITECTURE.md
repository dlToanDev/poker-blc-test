# KIẾN TRÚC HỆ THỐNG — POKER MINI DAPP

## 1. Tổng quan kiến trúc

Poker Mini DApp là ứng dụng phi tập trung thuần túy gồm hai lớp chính: **Smart Contract trên Ethereum (Hardhat Local)** đóng vai trò nguồn chân lý duy nhất (Single Source of Truth) và **Frontend React + Ethers.js v6** kết nối trực tiếp tới ví MetaMask mà không cần server backend hay cơ sở dữ liệu tập trung.

```mermaid
flowchart TD
  P["Người chơi A, B, C, D (2–4 ví MetaMask)"] --> UI["React + Vite Web DApp"]
  UI --> LS["Browser localStorage (Lưu secret 32-byte cục bộ)"]
  UI --> W["Ethers.js v6 BrowserProvider + Signer"]
  W --> RPC["Hardhat Local RPC (http://127.0.0.1:8545, chainId 31337)"]
  RPC --> SC["contracts/Poker.sol"]
  SC --> LIB["contracts/libraries/PokerHand.sol"]
  SC --> STATE["On-chain State: players, activeRoom, rooms"]
  SC --> EVT["Events: RoomCreated, SeedCommitted, GameFinished, Payout..."]
  EVT --> UI
```

### Nguyên tắc phân tách trách nhiệm
- **Smart Contract (`Poker.sol` + `PokerHand.sol`):** Lưu số dư điểm, quản lý vòng đời phòng, xác thực quyền `msg.sender`, xác minh hash Commit–Reveal, tráo bài 52 lá Fisher–Yates, chấm điểm 3 lá, chia pot và xử lý timeout.
- **Frontend (`frontend/src/`):** Hiển thị trạng thái đọc từ blockchain, sinh secret ngẫu nhiên 32 byte bằng `crypto.getRandomValues`, lưu secret vào `localStorage` riêng theo từng ví/phòng, ký giao dịch qua MetaMask và lắng nghe sự kiện + polling nhẹ để đồng bộ nhiều trình duyệt. Frontend **không bao giờ** tự quyết định người thắng hay tự thay đổi số dư.

---

## 2. Máy trạng thái phòng (Room State Machine)

```mermaid
stateDiagram-v2
  [*] --> Waiting: createRoom()
  Waiting --> Waiting: joinRoom() / leaveRoom()
  Waiting --> Committing: startGame() [Host, 2–4 người, < deadline]
  Waiting --> Cancelled: cancelWaiting() [Host < deadline hoặc Bất kỳ ai >= deadline]
  Committing --> Revealing: commitSeed() [Người cuối cùng commit]
  Committing --> Cancelled: claimTimeout() [Bất kỳ ai >= deadline]
  Revealing --> Finished: revealSeed() [Người cuối cùng reveal -> _settleShowdown]
  Revealing --> Cancelled: claimTimeout() [Bất kỳ ai >= deadline]
```

| Trạng thái | Cho phép vào/rời? | Thời hạn mặc định | Trạng thái tiếp theo |
|---|---|---|---|
| `Waiting (0)` | Có (tối đa 4 ghế) | 10 phút (`WAITING_TIMEOUT`) | `Committing` hoặc `Cancelled` |
| `Committing (1)` | Không (khóa ghế) | 3 phút (`COMMIT_TIMEOUT`) | `Revealing` hoặc `Cancelled` |
| `Revealing (2)` | Không (khóa ghế) | 3 phút (`REVEAL_TIMEOUT`) | `Finished` hoặc `Cancelled` |
| `Finished (3)` | Trạng thái cuối | Không | Không thể mở lại |
| `Cancelled (4)` | Trạng thái cuối | Không | Không thể mở lại |

---

## 3. Mô hình dữ liệu on-chain

```mermaid
erDiagram
  PLAYER {
    bool registered
    uint256 balance
    uint256 gamesPlayed
    uint256 gamesWon
  }
  ROOM {
    uint256 id
    address host
    GameState state
    FinishReason finishReason
    uint256 pot
    uint256 totalPot
    uint256 deadline
    uint8 playerCount
    uint8 commitCount
    uint8 revealCount
    uint8 winnerCount
  }
  SEAT {
    address player
    bytes32 commitment
    bool hasCommitted
    bytes32 seed
    bool hasRevealed
    uint8_3 cards
    uint256 score
    uint8 handCategory
    uint256 payout
  }
  PLAYER ||--o| ROOM : "activeRoom (0 hoặc 1 phòng đang chạy)"
  ROOM ||--|{ SEAT : "chứa cố định 4 ghế (0..playerCount-1 đang dùng)"
```

- `pot` lưu số điểm hiện đang bị khóa trong phòng; khi phòng kết thúc (`Finished`) hoặc bị hủy (`Cancelled`), `pot` được đặt về `0` trước khi cộng điểm thưởng/hoàn lại, trong khi `totalPot` giữ nguyên giá trị snapshot (20/30/40) phục vụ hiển thị lịch sử.
- Khi người thường rời phòng ở trạng thái `Waiting`, các ghế phía sau được dịch lên để danh sách người chơi luôn liên tục từ `0` đến `playerCount - 1` và xóa sạch ghế cuối.

---

## 4. Thuật toán cốt lõi

### 4.1. Commit–Reveal và chống tái sử dụng cam kết
```solidity
commitment = keccak256(abi.encode(
    block.chainid,
    address(this),
    roomId,
    player,
    secret
));
```
- Việc đưa đủ 5 thành phần (`chainid`, `address(this)`, `roomId`, `player`, `secret`) vào `abi.encode` giúp cam kết của người chơi A ở phòng #1 không thể bị sao chép để dùng cho phòng #2 hoặc ví B (đã kiểm chứng ở test T37).
- Secret lưu ở `localStorage` dùng key `poker_mini_secret_v1:<chainId>:<contract>:<roomId>:<player>` để tách biệt hoàn toàn giữa các tài khoản khi đổi ví.

### 4.2. Chia bài 52 lá không trùng bằng Fisher–Yates
1. Khi tất cả `playerCount` người chơi đã Reveal, hợp đồng tính hạt giống tổng:
   `finalSeed = keccak256(abi.encode(block.chainid, address(this), roomId, seeds))`
   với `seeds` là mảng cố định theo thứ tự ghế `0..playerCount-1`.
2. Khởi tạo bộ bài `deck = [0, 1, ..., 51]`.
3. Chạy Fisher–Yates cho `i = 0 .. (3 * playerCount - 1)`:
   - `rnd = uint256(keccak256(abi.encode(finalSeed, i)))`
   - `j = i + (rnd % (52 - i))`
   - Hoán đổi `deck[i]` và `deck[j]`.
4. Chia 3 lá liên tiếp cho từng ghế: `hands[seat][k] = deck[seat * 3 + k]`. Vì mỗi vị trí chỉ được lấy ra duy nhất một lần từ hoán vị của `[0..51]`, tuyệt đối không bao giờ xảy ra trùng lá bài.

### 4.3. Mã hóa lá bài & Chấm điểm cơ số 15 (`PokerHand.sol`)
- Mã hóa lá bài `cardId ∈ [0, 51]`:
  - `rank = (cardId % 13) + 2` (từ `2` đến `14`, với `11=J, 12=Q, 13=K, 14=A`)
  - `suit = cardId / 13` (`0=♠, 1=♥, 2=♦, 3=♣`)
- Sắp xếp 3 rank giảm dần `a >= b >= c`, xét `isFlush` và `straightHigh` (có xử lý đặc biệt `A-2-3` → `straightHigh = 3`; loại trừ `K-A-2`).
- Công thức điểm cơ số 15:
  $$\text{score} = \text{category} \times 15^3 + t_1 \times 15^2 + t_2 \times 15 + t_3$$
  Vì $t_1, t_2, t_3 \in [0, 14]$, tổng phần phụ tối đa là $14 \times 225 + 14 \times 15 + 14 = 3374 < 3375 = 15^3$, nên hạng bài cao hơn **luôn** có điểm lớn hơn mọi tổ hợp ở hạng bài thấp hơn.

### 4.4. Quy tắc chia Pot & Bất biến tổng điểm
- Chia nguyên: `baseShare = pot / n`, `remainder = pot % n`.
- `remainder` người nhận đầu tiên theo thứ tự ghế được cộng thêm `+1` điểm. Ví dụ pot = `40` chia cho 3 người thắng → `14`, `13`, `13` (tổng = `40`, không thất thoát điểm).
- **Bất biến (Invariant):** Tại mọi thời điểm trong toàn bộ vòng đời hợp đồng:
  $$\sum_{\text{registered}} \text{player.balance} + \sum_{\text{rooms}} \text{room.pot} = 1000 \times N_{\text{registered}}$$

---

## 5. Ranh giới bảo mật & Đồng bộ giao diện
- Không có quyền `owner/admin` để thay đổi số dư hoặc ép kết quả bài.
- Không có `payable`, không nhận/chuyển ETH hay ERC-20; không thực hiện external call khi thanh toán nên không có rủi ro reentrancy.
- Frontend đồng bộ countdown theo độ lệch giữa `latestBlock.timestamp` và đồng hồ máy cục bộ, kết hợp lắng nghe contract events và polling 2.5 giây có kiểm soát `seqRef` để chống race condition khi đổi tài khoản hoặc chuyển phòng nhanh.
