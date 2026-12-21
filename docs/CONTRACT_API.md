# ĐẶC TẢ API SMART CONTRACT — `Poker.sol` & `PokerHand.sol`

Tài liệu mô tả đầy đủ các hằng số, kiểu dữ liệu, hàm giao dịch, hàm đọc, sự kiện và mã lỗi của hợp đồng `contracts/Poker.sol`.

---

## 1. Hằng số công khai (`Poker.sol`)

| Hằng số | Kiểu | Giá trị | Ý nghĩa |
|---|---|---|---|
| `INITIAL_POINTS` | `uint256` | `1000` | Điểm mô phỏng cấp 1 lần khi đăng ký |
| `BET` | `uint256` | `10` | Phí cược cố định mỗi người/ván |
| `MIN_PLAYERS` | `uint8` | `2` | Số người tối thiểu để bắt đầu ván |
| `MAX_PLAYERS` | `uint8` | `4` | Số người tối đa mỗi phòng |
| `DECK_SIZE` | `uint8` | `52` | Kích thước bộ bài tiêu chuẩn |
| `HAND_SIZE` | `uint8` | `3` | Số lá bài chia cho mỗi người chơi |
| `WAITING_TIMEOUT` | `uint256` | `600` (10 phút) | Thời hạn tối đa của phòng chờ |
| `COMMIT_TIMEOUT` | `uint256` | `180` (3 phút) | Thời hạn tối đa của giai đoạn Commit |
| `REVEAL_TIMEOUT` | `uint256` | `180` (3 phút) | Thời hạn tối đa của giai đoạn Reveal |
| `MAX_ROOMS_PAGE_LIMIT` | `uint256` | `20` | Giới hạn tối đa bản ghi mỗi lần gọi `getRooms` |

---

## 2. Enum và Struct

### `GameState`
- `0` — `Waiting`: Đang chờ người chơi vào/ra.
- `1` — `Committing`: Đã bắt đầu, chờ mọi người gửi commitment hash.
- `2` — `Revealing`: Tất cả đã Commit, chờ mọi người công khai secret.
- `3` — `Finished`: Đã hoàn tất Showdown và chia pot.
- `4` — `Cancelled`: Đã hủy (do chủ phòng hủy hoặc hết hạn timeout).

### `FinishReason`
- `0` — `None`: Chưa kết thúc.
- `1` — `Showdown`: Hoàn thành lật bài và chấm điểm.
- `2` — `HostCancelled`: Chủ phòng hủy phòng Waiting trước hạn.
- `3` — `WaitingTimeout`: Hủy phòng Waiting đã quá hạn.
- `4` — `CommitTimeout`: Hết hạn giai đoạn Commit.
- `5` — `RevealTimeout`: Hết hạn giai đoạn Reveal.

### `PlayerView` (trả về từ `getPlayer`)
```solidity
struct PlayerView {
    bool registered;
    uint256 balance;
    uint256 gamesPlayed;
    uint256 gamesWon;
    uint256 activeRoomId; // 0 nếu không ở phòng nào đang hoạt động
}
```

### `RoomView` (trả về từ `getRoom` và `getRooms`)
```solidity
struct RoomView {
    uint256 id;
    address host;
    GameState state;
    FinishReason finishReason;
    uint256 pot;          // Điểm hiện đang khóa (về 0 khi kết thúc/hủy)
    uint256 totalPot;     // Tổng pot của ván (giữ nguyên cho lịch sử)
    uint256 deadline;     // Unix timestamp (giây) của giai đoạn hiện tại
    uint8 playerCount;
    uint8 commitCount;
    uint8 revealCount;
    uint8 winnerCount;
    address[4] winners;   // Chỉ chứa người thắng trong Showdown
}
```

### `Seat` (trả về mảng cố định 4 phần tử từ `getSeats`)
```solidity
struct Seat {
    address player;
    bytes32 commitment;
    bool hasCommitted;
    bytes32 seed;
    bool hasRevealed;
    uint8[3] cards;       // Chỉ có ý nghĩa khi Finished + Showdown
    uint256 score;
    uint8 handCategory;   // 0..5 (High Card -> Straight Flush)
    uint256 payout;       // Điểm nhận được khi Showdown hoặc hoàn/thưởng timeout
}
```

---

## 3. Các hàm thay đổi trạng thái (Write Functions)

| Hàm | Quyền gọi | Điều kiện kiểm tra | Tác động chính |
|---|---|---|---|
| `register()` | Ví chưa đăng ký | `!registered` | Gán `balance = 1000`, `registered = true`, emit `PlayerRegistered` |
| `createRoom()` | Ví đã đăng ký | `activeRoom == 0`, `balance >= 10` | Trừ 10 điểm, tăng `roomCount`, tạo phòng `Waiting`, đặt ghế 0 = host, `deadline = now + 10m`, trả về `roomId` |
| `joinRoom(uint256 roomId)` | Ví đã đăng ký | Phòng tồn tại, `Waiting`, `now < deadline`, `activeRoom == 0`, `playerCount < 4`, `balance >= 10` | Trừ 10 điểm, tăng `pot` & `totalPot`, thêm vào ghế kế tiếp, gán `activeRoom` |
| `leaveRoom(uint256 roomId)` | Thành viên không phải host | Phòng tồn tại, `Waiting`, `now < deadline`, là thành viên ≠ host | Dịch các ghế sau lên, xóa ghế cuối, giảm `pot` & `totalPot`, hoàn 10 điểm, đặt `activeRoom = 0` |
| `cancelWaiting(uint256 roomId)` | Host (`< deadline`) hoặc Bất kỳ ai (`>= deadline`) | Phòng tồn tại, `Waiting` | Đặt `state = Cancelled`, `pot = 0`, hoàn 10 điểm cho toàn bộ thành viên, giải phóng `activeRoom` |
| `startGame(uint256 roomId)` | Host | Phòng tồn tại, `Waiting`, `now < deadline`, `playerCount >= 2` | Chuyển `state = Committing`, đặt `deadline = now + 3m` |
| `commitSeed(uint256 roomId, bytes32 commitment)` | Thành viên | Phòng tồn tại, `Committing`, `now < deadline`, `commitment != 0`, chưa commit | Lưu `commitment`, tăng `commitCount`; nếu đủ người thì tự chuyển `Revealing` và đặt `deadline = now + 3m` |
| `revealSeed(uint256 roomId, bytes32 secret)` | Thành viên đã commit | Phòng tồn tại, `Revealing`, `now < deadline`, chưa reveal, `computeCommitment == commitment` | Lưu `seed`, tăng `revealCount`; nếu là người cuối cùng thì tự động gọi `_settleShowdown` trong cùng giao dịch |
| `claimTimeout(uint256 roomId)` | Bất kỳ ai | Phòng tồn tại, `Committing` hoặc `Revealing`, `now >= deadline` | Chuyển `Cancelled`, chia toàn bộ pot cho những người đã commit/reveal đúng hạn (hoặc hoàn tất cả nếu không ai làm), giải phóng `activeRoom` |

---

## 4. Các hàm chỉ đọc (Read-only View Functions)

| Hàm | Tham số | Giá trị trả về | Ghi chú |
|---|---|---|---|
| `getRoom(uint256 roomId)` | `roomId` | `RoomView` | Revert `RoomNotFound` nếu `roomId == 0` hoặc `> roomCount` |
| `getSeats(uint256 roomId)` | `roomId` | `Seat[4]` | Revert `RoomNotFound` nếu phòng không tồn tại |
| `getPlayer(address account)` | `account` | `PlayerView` | Đọc trạng thái đăng ký, số dư, số ván, số thắng và `activeRoomId` |
| `getRooms(uint256 offset, uint256 limit)` | `offset`, `limit` (`1..20`) | `RoomView[]` | `offset = 0` bắt đầu từ Phòng `#1`; trả mảng rỗng nếu `offset >= roomCount` |
| `computeCommitment(uint256 roomId, address player, bytes32 secret)` | `roomId`, `player`, `secret` | `bytes32` | Tính `keccak256(abi.encode(block.chainid, address(this), roomId, player, secret))` |
| `roomCount()` | — | `uint256` | Tổng số phòng đã được tạo |
| `players(address)` | `address` | `Player` | Mapping công khai thông tin người chơi |
| `activeRoom(address)` | `address` | `uint256` | Mapping công khai ID phòng đang hoạt động (`0` nếu trống) |

---

## 5. Events

- `PlayerRegistered(address indexed player)`
- `RoomCreated(uint256 indexed roomId, address indexed host)`
- `PlayerJoined(uint256 indexed roomId, address indexed player)`
- `PlayerLeft(uint256 indexed roomId, address indexed player)`
- `GameStarted(uint256 indexed roomId, uint8 playerCount)`
- `SeedCommitted(uint256 indexed roomId, address indexed player)`
- `RevealPhaseStarted(uint256 indexed roomId, uint256 deadline)`
- `SeedRevealed(uint256 indexed roomId, address indexed player)`
- `GameFinished(uint256 indexed roomId, address[] winners, uint256 pot)`
- `RoomCancelled(uint256 indexed roomId, FinishReason reason)`
- `Payout(uint256 indexed roomId, address indexed player, uint256 amount)`

---

## 6. Custom Errors

| Custom Error | Khi nào xảy ra |
|---|---|
| `PlayerNotRegistered()` | Gọi `createRoom`/`joinRoom` khi ví chưa đăng ký |
| `AlreadyRegistered()` | Gọi `register()` lần thứ hai |
| `InsufficientPoints()` | Số dư nhỏ hơn `BET` (10 điểm) |
| `RoomNotFound()` | `roomId == 0` hoặc `roomId > roomCount` |
| `RoomFull()` | Đã đủ 4 người chơi trong phòng |
| `AlreadyInRoom()` | Ví đang thuộc một phòng hoạt động khác (`activeRoom != 0`) |
| `NotMember()` | Người gọi không ngồi trong phòng |
| `NotHost()` | Người gọi không phải chủ phòng |
| `HostCannotLeave()` | Chủ phòng gọi `leaveRoom()` thay vì `cancelWaiting()` |
| `NotEnoughPlayers()` | Chủ phòng gọi `startGame()` khi mới có 1 người |
| `InvalidState()` | Gọi hàm sai trạng thái hiện tại của phòng |
| `DeadlinePassed()` | Gọi hành động khi `block.timestamp >= deadline` |
| `DeadlineNotReached()` | Gọi `claimTimeout()` khi `block.timestamp < deadline` |
| `InvalidCommitment()` | Gửi `commitment == bytes32(0)` |
| `AlreadyCommitted()` | Gửi commit lặp lại |
| `NotCommitted()` | Chưa commit mà gọi reveal |
| `AlreadyRevealed()` | Gọi reveal lặp lại |
| `InvalidSecret()` | Hash tính từ `secret` không khớp `commitment` đã lưu |
| `InvalidPagination()` | `limit == 0` hoặc `limit > 20` trong `getRooms` |
