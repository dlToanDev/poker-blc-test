# POKER DAPP — ĐẶC TẢ ĐỒ ÁN VÀ KẾ HOẠCH TRIỂN KHAI CHO CODEX

**Đề tài:** Hợp đồng thông minh cho game bài Poker phi tập trung  
**Phiên bản:** 1.0 — Đồ án kết thúc học phần  
**Phạm vi:** Poker Mini, 2–4 người chơi/phòng, Ethereum/Solidity, điểm ảo  
**Mục tiêu:** Một dự án chạy được trên máy local, có đủ source code, kiểm thử và tài liệu trình diễn, dễ hiểu với sinh viên.

> Đây là đặc tả triển khai dành cho Codex, không phải source code đã hoàn thành. Mọi công việc dưới đây cần được thực hiện thực tế trong repository và kiểm tra bằng lệnh chạy/test. Không mở rộng sang tiền thật hoặc hệ thống thương mại.

---

## 0. Chỉ thị chính dành cho Codex

Bạn đóng vai trò kỹ sư full-stack blockchain. Hãy xây dựng toàn bộ ứng dụng theo tài liệu này, từ khởi tạo project đến demo hoàn chỉnh.

### Nguyên tắc làm việc

1. Đọc toàn bộ tài liệu, kiểm tra repository hiện có và ghi kế hoạch triển khai vào `IMPLEMENTATION_PLAN.md`.
2. Thực hiện từng giai đoạn tại mục 11 theo đúng thứ tự. Cập nhật `PROGRESS.md` với trạng thái TODO / IN PROGRESS / DONE / BLOCKED, lệnh đã chạy và kết quả thực tế.
3. Tự chủ quyết định các chi tiết nhỏ chưa được nêu, ưu tiên giải pháp đơn giản, dễ bảo trì. Ghi rõ các giả định và thay đổi quan trọng.
4. Không dừng ở việc tạo cấu trúc hoặc mock giao diện. Phải kết nối frontend với hợp đồng thật trên local blockchain và chơi được một ván đầy đủ.
5. Không báo PASS nếu chưa chạy kiểm thử. Khi lỗi, sửa và chạy lại. Nếu công cụ hoặc môi trường không cho phép, ghi rõ blocker và không bịa kết quả.
6. Ưu tiên code dễ đọc, chia module hợp lý, hạn chế dependency không cần thiết. Viết chú thích cho thuật toán quan trọng và giải thích bằng tiếng Việt trong README.
7. Không xóa code người dùng không liên quan, không phá dữ liệu hoặc commit thay người dùng nếu chưa được yêu cầu. Tuân thủ AGENTS.md của repository nếu có.
8. Không dùng API key trả phí, không cần dịch vụ backend, không deploy mainnet, không sử dụng tiền thật, không yêu cầu private key của người dùng. Chỉ deploy testnet khi được người dùng đồng ý riêng.
9. Sau mỗi giai đoạn: hoàn thiện code, chạy kiểm tra phù hợp, cập nhật tài liệu. Cuối cùng cung cấp hướng dẫn chạy, kết quả kiểm thử, giới hạn và danh sách file.

## 1. Tổng quan và mục tiêu

Ứng dụng cho phép nhiều người kết nối ví MetaMask, tạo phòng Poker Mini và chơi trực tiếp thông qua smart contract. Hợp đồng lưu số dư điểm, trạng thái phòng, cam kết bí mật, xác định bộ bài, kết quả và tự động thanh toán điểm. Frontend đọc dữ liệu từ blockchain và gửi giao dịch thông qua ví người dùng.

### 1.1. Yêu cầu bắt buộc

- 2–4 người chơi mỗi phòng; không chấp nhận người thứ năm.
- Có thể tồn tại nhiều phòng độc lập; một ví chỉ tham gia tối đa một phòng đang hoạt động tại cùng thời điểm.
- Mỗi người đăng ký một lần, nhận 1.000 điểm mô phỏng.
- Phí tham gia mỗi ván cố định 10 điểm/người.
- Sử dụng bộ bài 52 lá, mỗi người 3 lá, không có lá trùng trong cùng ván.
- Chỉ chủ phòng được bắt đầu khi có ít nhất 2 người; không cần chờ đủ 4.
- Sử dụng Commit–Reveal để các người chơi cùng đóng góp nguồn ngẫu nhiên.
- Tự xác định thắng/hòa, chia điểm, xử lý hủy phòng và người không hoàn thành Commit–Reveal.
- Giao diện rõ ràng, dễ demo và không phụ thuộc dữ liệu giả.
- Phải có unit test cho hợp đồng, hướng dẫn deploy local và demo hai đến bốn ví.

### 1.2. Không thuộc phạm vi

- Không phải Texas Hold'em đầy đủ; không có flop/turn/river, call/raise/all-in, side pot hoặc bài tẩy bí mật.
- Không có cược bằng ETH hoặc token có giá trị, nạp/rút tiền, token ERC-20/NFT, chuyển điểm giữa người dùng hay đổi điểm ra tiền.
- Không có AI bot, chat, voice, matchmaking phức tạp, tài khoản bằng email, server backend, database, oracle hay dịch vụ lưu trữ bên ngoài.
- Không đảm bảo bảo mật, tính riêng tư hay công bằng ở mức casino thực tế. Đây là mô hình học tập.

## 2. Công nghệ và kiến trúc

| Thành phần | Công nghệ |
|---|---|
| Smart Contract | Solidity 0.8.x (pragma ^0.8.20, pin compiler tương thích trong config) |
| Công cụ blockchain | Hardhat, Ethers.js v6, JavaScript |
| Frontend | React, Vite, JavaScript |
| CSS | Tailwind CSS với thiết lập đúng major version đã chọn, hoặc CSS thuần nếu giảm phức tạp |
| Ví | MetaMask (EIP-1193 provider qua window.ethereum) |
| Kiểm thử | Hardhat + framework assertion tương thích, Vitest nếu cần cho logic frontend |
| Mạng mặc định | Hardhat local, chain ID 31337, RPC http://127.0.0.1:8545 |
| Quản lý mã nguồn | Git, npm, package-lock.json |

Chọn Node.js LTS và phiên bản thư viện tương thích với nhau. Kiểm tra phiên bản thực tế, pin dependency/lockfile và ghi rõ trong README. Không trộn cấu hình, plugin hoặc cú pháp của nhiều major Hardhat, Ethers hoặc Tailwind.

```mermaid
flowchart TD
  A[Người chơi A, B, C, D] --> UI[React Web DApp]
  UI --> W[MetaMask / Ethers.js]
  W --> RPC[Hardhat Blockchain Local]
  RPC --> SC[Poker.sol]
  SC --> P[Players và số dư điểm]
  SC --> R[Phòng, Commit–Reveal và trạng thái]
  SC --> G[Chia bài và chấm điểm]
  SC --> E[Events và kết quả]
  E --> UI
```

**Nguồn dữ liệu chuẩn:** Blockchain. Frontend chỉ hiển thị dữ liệu, tạo secret, lưu secret cục bộ và gửi lệnh; không tự quyết định ai thắng, không tự thay đổi số dư. Khi reload hoặc kết nối lại, lấy dữ liệu mới từ hợp đồng. Không dùng server trung gian.

## 3. Luật chơi và quy tắc nghiệp vụ

### 3.1. Ví dụ một ván

1. A, B, C và D đăng ký, mỗi người nhận 1.000 điểm.
2. A tạo phòng #1. Hợp đồng trừ/khóa 10 điểm của A.
3. B, C, D tham gia; hợp đồng khóa 10 điểm mỗi người. Pot = 40.
4. A bắt đầu ván. Không cho thêm/bớt người chơi khi đã bắt đầu.
5. Các người chơi gửi hash của secret riêng; sau khi tất cả commit, họ công khai secret.
6. Secret được kiểm tra. Khi đủ lượt reveal, hợp đồng tự chia 12 lá không trùng và chấm điểm.
7. Người có bộ bài mạnh nhất nhận pot. Nếu B thắng: B có 1.030 điểm, A/C/D có 990 điểm.
8. Phòng chuyển Finished, giải phóng active room của mọi người. Ai cũng có thể kiểm tra kết quả on-chain.

### 3.2. Xếp hạng 3 lá bài (quy ước của Poker Mini)

| Mức | Loại bài | Ví dụ | So sánh nếu cùng loại |
|---:|---|---|---|
| 5 | Thùng phá sảnh (Straight Flush) | Q♠ K♠ A♠ | Lá cao nhất của sảnh |
| 4 | Bộ ba (Three of a Kind) | K♠ K♥ K♦ | Giá trị bộ ba |
| 3 | Sảnh (Straight) | 7♠ 8♥ 9♣ | Lá cao nhất của sảnh |
| 2 | Thùng (Flush) | 2♥ 6♥ J♥ | So từng lá từ cao xuống thấp |
| 1 | Một đôi (Pair) | A♠ A♦ K♣ | Giá trị đôi, sau đó kicker |
| 0 | Bài cao (High Card) | 3♠ 7♥ Q♣ | So từng lá từ cao xuống thấp |

- Rank: 2 thấp nhất, A = 14 cao nhất. Riêng A-2-3 là sảnh thấp nhất, high = 3. Q-K-A là sảnh cao nhất, high = 14; K-A-2 không phải sảnh.
- Các chất ngang nhau; không dùng chất để phá hòa.
- Đây là game đối chiếu 3 lá một lần, không có vòng cược sau chia bài.
- Nhiều người đồng hạng cao nhất cùng nhận pot. Chia nguyên theo số người thắng; phần dư từng điểm được chia cho những người thắng theo thứ tự ghế từ đầu. Ví dụ pot 40, ba người hòa cao nhất: 14/13/13. Không làm mất điểm.
- Nếu tất cả hòa, mỗi người nhận lại mức cược 10 điểm.

### 3.3. Trạng thái phòng

```mermaid
stateDiagram-v2
  [*] --> Waiting: createRoom
  Waiting --> Waiting: joinRoom / leaveRoom
  Waiting --> Committing: startGame
  Waiting --> Cancelled: cancelWaiting
  Committing --> Revealing: tất cả commit
  Committing --> Cancelled: timeout commit
  Revealing --> Finished: tất cả reveal / settle
  Revealing --> Cancelled: timeout reveal
```

Waiting cho phép tham gia/rời phòng. Committing và Revealing khóa danh sách người chơi. Finished/Cancelled là trạng thái cuối không thể mở lại. Ván mới = phòng mới.

### 3.4. Timeout và bỏ cuộc

Đặt hằng số ban đầu: WAITING_TIMEOUT = 10 phút, COMMIT_TIMEOUT = 3 phút, REVEAL_TIMEOUT = 3 phút. Có thể điều chỉnh cấu hình local để demo, nhưng phải kiểm thử chính xác.

- Thời hạn được lấy từ block.timestamp khi bắt đầu từng giai đoạn, chỉ phục vụ timeout, không dùng để sinh bài.
- Hành động hợp lệ trước thời hạn (`block.timestamp < deadline`), claim timeout khi đã đến hạn (`>= deadline`).
- Waiting: người tham gia không phải chủ phòng có thể rời trước hạn và nhận lại 10 điểm. Chủ phòng muốn rời thì hủy cả phòng, hoàn lại toàn bộ. Bất kỳ ai có thể hủy phòng Waiting đã hết hạn.
- Committing hết hạn: nếu một số người đã commit, họ chia toàn bộ pot theo quy tắc chia nguyên/ghế; người chưa commit mất phần điểm đã khóa. Không chia bài. Nếu không ai commit, hoàn lại cho tất cả.
- Revealing hết hạn: tương tự, chia pot cho những người đã reveal hợp lệ; nếu không ai reveal thì hoàn điểm cho tất cả. Không chia bài.
- Phòng timeout chuyển Cancelled, có finishReason và danh sách người được hoàn/thưởng, giải phóng activeRoom. Dùng event để phân biệt hủy thường và timeout.
- Bất kỳ ai có thể gọi claimTimeout sau deadline; timeout không tự chạy khi không có giao dịch.
- Mất kết nối ví không đồng nghĩa bỏ cuộc ngay. Cho người chơi kết nối lại trước hạn. Nếu mất secret, không thể reveal hợp lệ.
- Người chơi có thể cố tình không reveal để phá ván, vì vậy cơ chế điểm phạt chỉ giảm động cơ, không bảo đảm ngẫu nhiên công bằng tuyệt đối.

## 4. Thiết kế dữ liệu Smart Contract

Tạo `contracts/Poker.sol` và có thể tách `contracts/libraries/PokerHand.sol` cho thuật toán đánh giá bộ bài. Không cần quyền owner/admin thay đổi kết quả hoặc chỉnh số dư tùy ý.

### 4.1. Hằng số

```solidity
uint256 public constant INITIAL_POINTS = 1000;
uint256 public constant BET = 10;
uint8 public constant MIN_PLAYERS = 2;
uint8 public constant MAX_PLAYERS = 4;
uint8 public constant DECK_SIZE = 52;
uint8 public constant HAND_SIZE = 3;
```

Các timeout là hằng số public hoặc tham số constructor có kiểm soát, ghi trong README. Room ID bắt đầu từ 1, 0 = chưa tham gia phòng.

### 4.2. Mô hình dữ liệu (tham khảo)

```solidity
enum GameState { Waiting, Committing, Revealing, Finished, Cancelled }
enum FinishReason { None, Showdown, HostCancelled, WaitingTimeout, CommitTimeout, RevealTimeout }

struct Player {
    bool registered;
    uint256 balance;
    uint256 gamesPlayed;
    uint256 gamesWon;
}

struct Seat {
    address player;
    bytes32 commitment;
    bool hasCommitted;
    bytes32 seed;
    bool hasRevealed;
    uint8[3] cards;
    uint256 score;
    uint256 payout;
}

struct Room {
    uint256 id;
    address host;
    GameState state;
    FinishReason finishReason;
    uint256 pot;
    uint256 deadline;
    uint8 playerCount;
    uint8 commitCount;
    uint8 revealCount;
    Seat[4] seats;
    uint8 winnerCount;
    address[4] winners;
}

mapping(address => Player) public players;
mapping(address => uint256) public activeRoom;
mapping(uint256 => Room) private rooms;
uint256 public roomCount;
```

Đây là khung dữ liệu định hướng, Codex có thể chỉnh kiểu để dễ test và tránh stack too deep. Nếu dùng seat cố định, khi một người không phải chủ phòng rời Waiting, dịch các seat sau lên để slot đang hoạt động liên tục từ 0 đến playerCount - 1, xóa seat cuối. Đến lúc start, danh sách và thứ tự ghế cố định.

Không dùng winnerCount/winners cho người nhận hoàn điểm khi đơn thuần hủy phòng; sử dụng payout, finishReason riêng. Quy ước thống kê: gamesPlayed tăng cho người tham gia khi ván Showdown hoàn tất, gamesWon tăng cho mọi người đồng hạng thắng trong Showdown; ván Cancelled không tính thắng/thua. Số liệu Timeout có thể hiển thị riêng, không bắt buộc.

### 4.3. Giao diện hàm bắt buộc

| Hàm | Quyền gọi | Kiểm tra chính / kết quả |
|---|---|---|
| register() | Bất kỳ ví chưa đăng ký | Nhận đúng 1.000 điểm, không nhận hai lần |
| createRoom() | Ví đã đăng ký, đủ điểm, không có activeRoom | Khóa BET, tạo ID, tự ngồi ghế đầu, đặt Waiting deadline |
| joinRoom(roomId) | Ví đã đăng ký, đủ điểm, không có activeRoom | Room tồn tại, Waiting chưa hết hạn, còn ghế, không tham gia trùng |
| leaveRoom(roomId) | Thành viên không phải host | Waiting chưa hết hạn, giải phóng seat/activeRoom, hoàn BET |
| cancelWaiting(roomId) | Host trước hạn hoặc bất kỳ ai sau hạn | Waiting, hoàn điểm cho mọi thành viên, chuyển Cancelled |
| startGame(roomId) | Host | Waiting chưa hết hạn, 2–4 người, đặt Commit deadline |
| commitSeed(roomId, commitment) | Thành viên | Committing trước hạn, chưa commit, commitment khác 0 |
| revealSeed(roomId, secret) | Thành viên | Revealing trước hạn, đã commit, chưa reveal, hash khớp |
| claimTimeout(roomId) | Bất kỳ ai | Room Committing/Revealing hết hạn, xử lý một lần |
| getRoom(roomId) | Read-only | Trả dữ liệu phòng đủ render frontend |
| getSeats(roomId) | Read-only | Trả dữ liệu 4 ghế, gồm cards/score/payout; UI chỉ hiện cards sau Showdown |
| getPlayer(address) | Read-only | Số dư, số ván, số thắng, trạng thái đăng ký, activeRoom |
| getRooms(offset, limit) | Read-only | Đọc ID/summary theo trang; limit tối đa 20; tránh loop không giới hạn |
| computeCommitment(roomId, player, secret) | View | Tính hash đúng quy ước để đối chiếu |

Với `getRooms`: offset là số record đã bỏ qua (0 => ID 1); nếu offset >= roomCount trả mảng rỗng. limit 1–20. Các room không tồn tại phải revert rõ ràng ở các hàm lấy từng phòng/giao dịch, không nhầm room mặc định với Waiting.

Sau lượt commit cuối, tự chuyển Revealing và cập nhật deadline. Sau lượt reveal cuối, gọi hàm nội bộ `_settleShowdown` ngay trong cùng giao dịch để không phụ thuộc host/third party kết thúc ván. Không cần giao dịch dealCards/finishGame riêng. Các helper như `_isMember`, `_dealCards`, `_evaluateHand`, `_distributePot`, `_releaseActiveRooms` không được cho phép người ngoài gọi tùy ý.

### 4.4. Events

Định nghĩa events có indexed roomId/player phù hợp, ví dụ:

- PlayerRegistered(address indexed player)
- RoomCreated(uint256 indexed roomId, address indexed host)
- PlayerJoined(uint256 indexed roomId, address indexed player)
- PlayerLeft(uint256 indexed roomId, address indexed player)
- GameStarted(uint256 indexed roomId, uint8 playerCount)
- SeedCommitted(uint256 indexed roomId, address indexed player)
- RevealPhaseStarted(uint256 indexed roomId, uint256 deadline)
- SeedRevealed(uint256 indexed roomId, address indexed player)
- GameFinished(uint256 indexed roomId, address[] winners, uint256 pot)
- RoomCancelled(uint256 indexed roomId, FinishReason reason)
- Payout(uint256 indexed roomId, address indexed player, uint256 amount)

Sử dụng revert/custom errors có ý nghĩa: PlayerNotRegistered, AlreadyRegistered, InsufficientPoints, RoomNotFound, RoomFull, AlreadyInRoom, NotMember, NotHost, InvalidState, DeadlinePassed, InvalidCommitment, AlreadyCommitted, AlreadyRevealed, DeadlineNotReached. Frontend ánh xạ lỗi sang tiếng Việt. Không log secret khi commit.

## 5. Thuật toán Commit–Reveal và chia bài

### 5.1. Lý do thiết kế

Smart contract không tự sinh số ngẫu nhiên bí mật một cách đáng tin cậy; dữ liệu blockchain có thể được đọc công khai, kể cả dữ liệu private trong Solidity. Mô hình này sử dụng secret do từng người tạo ngoài blockchain, cam kết hash trước khi bất kỳ secret nào được công khai.

### 5.2. Tạo và verify cam kết

Frontend tạo đúng 32 byte bằng `crypto.getRandomValues(new Uint8Array(32))` và chuyển sang bytes32 hex. Không dùng Math.random, timestamp, PIN ngắn hoặc password tự đặt làm secret.

Hash phải đồng nhất giữa Solidity và JavaScript:

```solidity
keccak256(abi.encode(
    block.chainid,
    address(this),
    roomId,
    player,
    secret
))
```

Ethers.js v6 dùng `AbiCoder.defaultAbiCoder().encode(["uint256","address","uint256","address","bytes32"], [chainId, contractAddress, roomId, playerAddress, secret])`, sau đó `keccak256`. Không nhầm với solidityPackedKeccak256.

- Lưu secret localStorage trước khi gửi commit, theo key gồm chain ID, contract address, room ID và địa chỉ ví chuẩn hóa.
- Không cho tạo secret mới nếu đã commit thành công; nếu giao dịch chưa xác định kết quả, đọc on-chain trước khi retry.
- Khi sang Reveal, tải secret đã lưu và kiểm tra hash khớp. Nếu mất secret, hiện cảnh báo không thể lật bài; tuyệt đối không gửi random secret thay thế.
- Có thể cung cấp nút sao lưu secret cục bộ (copy thủ công và cảnh báo không chia sẻ trước Reveal); không gửi secret sang dịch vụ ngoài, không log secret vào console.
- Mỗi người chỉ commit/reveal một lần. Không reveal trước khi cả phòng commit.
- Xóa secret local khi phòng Finished/Cancelled sau khi xác minh on-chain.
- Seed đã reveal là công khai. Không giả vờ bài vẫn bí mật trên blockchain.

### 5.3. Sinh bộ bài và chia bài không trùng

1. Khi tất cả đã reveal hợp lệ, lấy danh sách seed theo thứ tự seat cố định.
2. Tính finalSeed từ domain gồm chain ID, địa chỉ contract, room ID và mảng seed có thứ tự, dùng `keccak256(abi.encode(...))`.
3. Khởi tạo deck = [0, 1, ..., 51].
4. Fisher–Yates từng lượt: với i = 0 đến 3 * playerCount - 1, tính rnd = uint256(keccak256(abi.encode(finalSeed, i))); j = i + rnd % (52 - i); swap(deck[i], deck[j]).
5. Chia 3 lá liên tiếp/seat, tức deck[seat * 3 + k], k từ 0 đến 2.
6. Lưu cards từng người. Chấm score, tìm max, tìm tất cả người có score = max, chia pot.

Card encoding:

- card ID 0–51; rank = cardId % 13 + 2 (2…14); suit = cardId / 13 (0=♠, 1=♥, 2=♦, 3=♣).
- Frontend dùng đúng encoding này. Ví dụ ID 0 = 2♠, ID 12 = A♠, ID 13 = 2♥.
- Cards/score chỉ có ý nghĩa trong Finished + Showdown; ID 0 là lá hợp lệ, không dùng nó làm dấu hiệu “chưa chia”.
- Dùng `uint8` cho card ID. Cần kiểm tra input nếu expose evaluator để test.
- Modulo có sai lệch xác suất rất nhỏ; Commit–Reveal có rủi ro last revealer cố tình bỏ ván, block timestamp chỉ dành cho timeout. Không tuyên bố thuật toán là RNG đạt chuẩn sản phẩm có tiền thật.

### 5.4. Mã hóa điểm bộ bài

Sắp xếp rank giảm dần là r1 >= r2 >= r3. Kiểm tra flush, straight (bao gồm A-2-3), trip, pair. Điểm numeric dùng cơ số 15 để ưu tiên category trước tie-break:

```text
score = category * 15^3 + t1 * 15^2 + t2 * 15 + t3
```

- Straight Flush/Straight: t1 = straightHigh, t2=t3=0.
- Three of a Kind: t1 = rank bộ ba.
- Flush/High Card: t1=r1, t2=r2, t3=r3.
- Pair: t1=rank đôi, t2=kicker, t3=0.
- Tất cả chữ số từ 0–14, nên không thể ghi đè category.
- Ví dụ đôi A với kicker K mạnh hơn đôi A kicker Q; đôi K mạnh hơn mọi bộ bài High Card; hai hand có cùng rank tương ứng nhưng khác chất có cùng score khi cùng category.
- Có thể trả riêng category để UI dễ hiển thị; không dùng điểm số frontend làm dữ liệu quyết định thắng.

## 6. Quản lý điểm, thanh toán và tính nhất quán

- Số dư không được âm và không có mint tùy ý. Sau register, không có chức năng cấp thêm điểm. Người hết điểm có thể không tham gia; không tạo reset cho một ví thật để tránh phá logic. Dùng local network reset khi demo.
- Mỗi create/join trừ đúng 10 một lần và tăng pot đúng 10.
- leave Waiting hoàn đúng 10, pot giảm đúng 10; nếu host cancel/Waiting timeout thì hoàn đúng 10 cho tất cả.
- Khi settle/cancel, snapshot pot trước khi phân phối, ghi payout theo seat, đặt pot = 0 và state cuối trước khi hoàn tất, cộng điểm vào balances một lần. Có thể lưu totalPot riêng để UI lịch sử vẫn thấy 20/30/40.
- Với mỗi room cuối, tổng payout phải bằng pot khóa trước khi kết thúc. Không External Call để chuyển tiền, không payable.
- Invariant kiểm thử: tổng số dư của tất cả ví đã đăng ký + tổng pot của mọi phòng đang hoạt động = 1.000 * số ví đã đăng ký (không tồn tại burn hoặc mint ngoài register).
- activeRoom[player] = 0 sau leave/finish/cancel; không giải phóng activeRoom của ví không còn thuộc phòng.
- State cuối không được chơi lại, không nhận thưởng hai lần.
- Dữ liệu lịch sử không bị ghi đè bằng phòng mới.
- Về mặt bảo mật: validate trạng thái, quyền thành viên, host, room tồn tại, số dư, giới hạn playerCount và deadline trước ghi dữ liệu; các vòng lặp giới hạn theo 4 người/52 lá/20 records; không để caller cung cấp kết quả hoặc tự sửa pot.

## 7. Frontend: thiết kế giao diện và UX

### 7.1. Phong cách

Bàn Poker 2D hiện đại, nền xanh đậm, bàn oval xanh lá nỉ, viền nâu/gold, lá bài trắng dễ đọc, chip điểm ảo, chữ sáng tương phản. Sử dụng SVG/CSS nguyên bản để vẽ lá bài và bàn (không lấy hình từ sản phẩm poker thương mại). Tiếng Việt là chính. Responsive desktop và mobile; hỗ trợ thao tác keyboard, nút có label/disabled rõ ràng, màu không phải dấu hiệu duy nhất.

### 7.2. Màn hình

**A. Lobby**

- Header: tên Poker DApp, nút kết nối ví, rút gọn address, network, điểm hiện tại.
- Nếu ví chưa đăng ký: nút Đăng ký — nhận 1.000 điểm.
- Danh sách phòng: ID, host, số người, trạng thái, mức cược, nút tham gia/xem; hỗ trợ phân trang hoặc “Tải thêm”.
- Nút Tạo phòng, nhập ID để tham gia nhanh. Không cho tạo/join nếu ví chưa đăng ký, thiếu điểm, sai network hoặc đã có activeRoom.
- Khi refresh, nếu có activeRoom hợp lệ, điều hướng/cho phép quay lại phòng.

**B. Phòng chờ**

- Bàn oval, 4 vị trí cố định, ghế trống hiện “Đang chờ”.
- Mỗi ghế hiện avatar đơn giản, address, chủ phòng/you, trạng thái.
- ID phòng có Copy ID; tổng pot và số người 2–4; countdown.
- Host nút Bắt đầu khi 2–4 người, Hủy phòng; người khác nút Rời phòng.
- Có nút quay về lobby nhưng không nhầm với leaveRoom; hiển thị rõ nếu ví vẫn nằm trong phòng.

**C. Trong ván**

- Commit: hiển thị “Gửi cam kết”, số người hoàn thành, thời gian còn lại. Chỉ tạo secret cho ví thuộc phòng và chỉ gửi sau khi người dùng bấm.
- Reveal: hiển thị “Lật bài” hoặc “Công khai secret”, tiến độ người chơi và thời gian.
- Không hiển thị mặt bài trước kết quả. Các lá úp chỉ là minh họa, không ngụ ý bài đã được chia bí mật.
- Countdown dựa trên deadline on-chain và đồng bộ timestamp block; khi hết giờ, hiện nút Xử lý hết hạn (claimTimeout).
- Trạng thái giao dịch: chờ xác nhận ví → đang mining → thành công / thất bại. Hiển thị TxHash và thông báo có thể thử lại; không block vĩnh viễn khi người dùng reject.
- Không giả lập auto commit/reveal cho ví khác. Mỗi ví phải ký giao dịch của chính nó.

**D. Kết quả**

- Hiện 3 lá từng người, loại bài, người thắng hoặc hòa, điểm nhận, pot, số dư mới.
- Nếu Cancelled: hiện lý do và số điểm từng người nhận/được hoàn, không hiện bài giả.
- Nút Về sảnh / Tạo ván mới. Không gọi startGame với ID cũ.
- Cho phép xem lịch sử phòng đã hoàn thành theo dữ liệu on-chain, gồm ID, host, người chơi, trạng thái, kết quả, payout.

### 7.3. Kết nối ví và cập nhật dữ liệu

- Phát hiện thiếu MetaMask; thông báo cài đặt, không yêu cầu nhập seed phrase/private key.
- Chỉ gọi eth_requestAccounts sau thao tác bấm của người dùng. Dùng BrowserProvider của Ethers v6; signer đúng ví đang kết nối.
- Xử lý accountsChanged, chainChanged; reset state liên quan, đọc lại contract, activeRoom và số dư; remove listener khi component unmount.
- Kiểm tra chain ID và contract code tồn tại; nếu sai network thì nút hướng dẫn thêm/chuyển Hardhat Local, không gửi giao dịch.
- Địa chỉ và ABI lấy từ deployment artifact, không nhúng địa chỉ cố định không tồn tại. Script deploy xuất chainId, address, ABI vào frontend.
- Dùng event subscription và/hoặc polling nhẹ (ví dụ 2–4 giây) để đồng bộ nhiều trình duyệt. Sau tx.wait đọc lại dữ liệu ngay; chống race condition khi chuyển phòng/account. Dọn timer/listener.
- Xử lý BigInt khi hiển thị hoặc chuyển thành số trong phạm vi nhỏ; không JSON.stringify BigInt trực tiếp.
- Các lỗi bị reject/revert hiển thị rõ, không báo giao dịch thành công khi chưa mined.
- Local network khởi động lại làm mất chain state; nếu deploy lại, cập nhật artifact và kiểm tra UI đang dùng đúng contract/network.

## 8. Cấu trúc repository

```text
decentralized-poker/
├── contracts/
│   ├── Poker.sol
│   └── libraries/
│       └── PokerHand.sol
├── test/
│   ├── Poker.registration.test.js
│   ├── Poker.rooms.test.js
│   ├── Poker.game.test.js
│   ├── Poker.timeout.test.js
│   └── Poker.hand.test.js
├── scripts/
│   ├── deploy.js
│   └── demo.js
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── WalletHeader.jsx
│   │   │   ├── RoomCard.jsx
│   │   │   ├── PokerTable.jsx
│   │   │   ├── PlayerSeat.jsx
│   │   │   ├── PlayingCard.jsx
│   │   │   └── TxStatus.jsx
│   │   ├── pages/
│   │   │   ├── Lobby.jsx
│   │   │   ├── Room.jsx
│   │   │   └── History.jsx
│   │   ├── hooks/
│   │   │   ├── useWallet.js
│   │   │   └── usePokerRoom.js
│   │   ├── lib/
│   │   │   ├── pokerContract.js
│   │   │   ├── commitment.js
│   │   │   ├── cardUtils.js
│   │   │   └── errors.js
│   │   ├── deployment/
│   │   │   └── local.json
│   │   ├── App.jsx
│   │   └── styles.css
│   ├── package.json
│   └── vite.config.js
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CONTRACT_API.md
│   ├── TEST_REPORT.md
│   └── DEMO_GUIDE.md
├── hardhat.config.js
├── package.json
├── package-lock.json
├── .gitignore
├── IMPLEMENTATION_PLAN.md
├── PROGRESS.md
└── README.md
```

Tên file có thể điều chỉnh theo stack thực tế. Không commit node_modules, cache, artifacts lớn, private key, .env thật. ABI/deployment local cần có cách tái tạo tự động.

## 9. Kiểm thử bắt buộc

Dùng signer khác nhau từ Hardhat để mô phỏng 4 người cùng lúc. Tạo fixture độc lập cho mỗi test. Dùng time helpers của môi trường test để tăng thời gian; không chờ thật 3–10 phút. Khóa test vào đúng kết quả và sự thay đổi state, không chỉ “không revert”.

| ID | Trường hợp | Kỳ vọng |
|---|---|---|
| T01 | Register lần đầu | Balance = 1.000, registered true |
| T02 | Register lại | Revert, số dư không đổi |
| T03 | Ví chưa đăng ký tạo/join | Revert |
| T04 | Tạo phòng | ID > 0, 1 ghế, pot=10, balance=990 |
| T05 | Join đến 4 | playerCount=4, pot=40 |
| T06 | Ví thứ 5 join | Revert RoomFull |
| T07 | Ví đã nằm trong room tạo/join room khác | Revert |
| T08 | Không đủ điểm | Revert (tạo trạng thái bằng flow hợp lệ/fixture test, không thêm admin mint) |
| T09 | Người ngoài start/leave/commit/reveal | Revert |
| T10 | Host start khi chỉ 1 người | Revert |
| T11 | Start 2, 3 và 4 người | Chuyển Committing, xác định deadline |
| T12 | Join/rời khi đã start | Revert |
| T13 | Người thường rời Waiting | Hoàn đúng 10, seat được xóa, pot giảm, activeRoom=0 |
| T14 | Host cancel Waiting | Hoàn toàn bộ, Cancelled |
| T15 | Room ID không tồn tại | Revert; không tạo room giả |
| T16 | Commit trước start, commitment=0, commit lặp | Revert |
| T17 | Người cuối commit | Revealing, reset deadline |
| T18 | Reveal sớm hoặc sai secret | Revert |
| T19 | Reveal lặp | Revert |
| T20 | Đúng hash JS ↔ Solidity | Kết quả giống nhau với vector test cố định |
| T21 | Showdown 2/3/4 người | Mỗi người đúng 3 lá; ID 0–51; không trùng |
| T22 | Xếp hạng cả 6 loại | Thứ tự đúng, A-2-3 hợp lệ, K-A-2 không phải sảnh |
| T23 | Tie-break | Đôi/kicker, rank flush, high-card, sảnh so đúng |
| T24 | Cùng loại và rank, khác chất | Score hòa (nếu cùng category) |
| T25 | Một người thắng | Payout bằng pot, balances chuẩn, Finished |
| T26 | Hai/ba/nhiều người đồng hạng | Chia đúng, không mất phần dư, cập nhật stats |
| T27 | Kết thúc lặp | Revert, không thưởng lần hai |
| T28 | Waiting hết hạn | Bất kỳ ai hủy và hoàn toàn bộ |
| T29 | Commit timeout một số/không ai commit | Payout theo mục 3.4, trạng thái Cancelled |
| T30 | Reveal timeout một số/không ai reveal | Payout theo mục 3.4, trạng thái Cancelled |
| T31 | ClaimTimeout trước hạn | Revert |
| T32 | Commit/reveal tại hoặc sau deadline | Revert |
| T33 | Hai phòng song song | Không lẫn seat, secret, pot và lịch sử |
| T34 | Sau kết thúc/hủy, chơi phòng mới | activeRoom reset và lịch sử giữ nguyên |
| T35 | Paginate room list | limit<=20, offset hợp lệ, mảng rỗng cuối danh sách |
| T36 | Invariant tổng điểm | Không sinh/mất điểm qua create/join/leave/finish/timeout |
| T37 | Secret cam kết với room/người khác | Không reveal được cho room hoặc ví khác |
| T38 | UI không có ví/sai mạng/reject giao dịch | Cảnh báo rõ, nút không treo |
| T39 | UI hai-nhiều account/profiles | Lobby, phòng và trạng thái tự đồng bộ |
| T40 | UI refresh/đổi account/đổi network | Không lộ secret ví khác, không dùng state phòng cũ |

Gợi ý kiểm tra tie bằng test harness cho thư viện payout/evaluator hoặc seeds xác định đã tìm trước trong test. Không thêm hàm người ngoài gọi được để ép kết quả hoặc đặt số dư vào hợp đồng sản phẩm. Ghi riêng unit test tự động, integration test local và kiểm tra UI thủ công. Chụp screenshot màn hình lobby/bàn/kết quả nếu môi trường cho phép.

## 10. Yêu cầu triển khai và chạy local

Cung cấp npm scripts hoạt động thực tế, ví dụ:

```bash
# Cài dependency gốc
npm install

# Compile và test
npm run compile
npm test

# Terminal 1: blockchain local
npm run node

# Terminal 2: deploy lên đúng node đang chạy
npm run deploy:local

# Terminal 3: chạy frontend
cd frontend
npm install
npm run dev
```

Cấu hình nên có các lệnh `compile`, `test`, `node`, `deploy:local`, `demo:local` ở package.json gốc; tùy phiên bản Hardhat mà command/plugin khác nhau, nhưng các script phải chạy đúng. Frontend cung cấp `dev`, `build`, `lint` nếu thiết lập linter.

### Chuẩn bị MetaMask để demo

1. Chạy node và deploy. Xác nhận chain ID/RPC theo cấu hình.
2. Thêm mạng local Hardhat (chain ID 31337, RPC trên, currency ETH test giả lập).
3. Dùng các tài khoản do Hardhat node sinh cho mục đích local. Không dùng ví chứa tài sản thật; không công khai/import key của ví thật vào project.
4. Để demo hai hoặc bốn người, mở 2–4 browser profile độc lập với account Hardhat riêng; có thể dùng 2 profile cho demo tối thiểu. Hai tab dùng cùng một MetaMask profile có thể chia sẻ selected account, không giả định tab = ví độc lập.
5. Kết nối, đăng ký, tạo/join cùng room ID, start, từng người commit, từng người reveal, xem kết quả.
6. Script demo.js dùng signer local (không qua MetaMask) để chạy tự động flow 4 người, in địa chỉ, room, điểm trước/sau, bài và người thắng; dùng bổ sung khi cần kiểm chứng hợp đồng. Chỉ chạy trên chain local được xác minh.

Ghi rõ phí gas ETH local chỉ là phí giao dịch mô phỏng, không liên quan điểm cược. Nếu cần, thêm thủ tục reset local (dừng node, mở lại, deploy lại, clear state frontend phù hợp); không tự xóa dữ liệu ngoài project.

## 11. Kế hoạch triển khai tuần tự

| Giai đoạn | Việc cần làm | Tiêu chí hoàn thành |
|---|---|---|
| 0. Khảo sát | Đọc tài liệu, AGENTS.md; kiểm tra repo, Node/npm; tạo IMPLEMENTATION_PLAN, PROGRESS | Không phá file có sẵn; xác định stack và command |
| 1. Khởi tạo | Hardhat project, config compiler, script npm, React/Vite skeleton, gitignore | Compile mẫu và frontend chạy/build được |
| 2. Smart contract cơ bản | Register, ID/mapping, create/join/leave/cancel/start, getters, events | Pass T01–T15 liên quan |
| 3. Thuật toán bài | Card encoding, evaluator, tie-break, Fisher–Yates | Pass các test rank, tie, bài duy nhất; không thêm API ép bài |
| 4. Hoàn thiện ván | Commit–Reveal, deadlines, payout, timeout, activeRoom, stats | Pass T16–T37; invariant điểm |
| 5. Deploy và demo CLI | deploy.js xuất ABI/address/chainId; demo.js chạy 4 người | Deploy thành công; ván 4 người kết thúc trên local node |
| 6. Frontend Lobby | Wallet hook, contract client, register, room list, create/join | Ví thực gửi giao dịch và đọc dữ liệu đúng |
| 7. Frontend Game | Bàn 4 ghế, waiting/start/leave/cancel, commit/reveal, timeout, kết quả | Chơi end-to-end 2 và 4 ví độc lập nếu môi trường hỗ trợ |
| 8. Hoàn thiện | Lịch sử, xử lý lỗi, reload, responsive, accessibility | T38–T40 kiểm tra thực tế; không placeholder |
| 9. QA + tài liệu | Chạy test/build/lint, review lỗi, README/docs, hướng dẫn demo, báo cáo | Kết quả kiểm chứng được; mô tả hạn chế trung thực |

Không chuyển bước nếu lỗi core chưa xử lý. Có thể phân tách nhiều commit/đợt công việc nhưng không tự commit nếu người dùng chưa yêu cầu. Nếu có blocker môi trường, vẫn hoàn thiện các phần có thể làm, ghi đúng phần chưa được kiểm chứng.

### Checklist bàn giao

- [ ] Source hợp đồng và thuật toán đã hoàn thiện.
- [ ] Build/compile/test chạy thật, report có số test pass/fail/skip và lệnh tương ứng.
- [ ] Contract deploy local tự động xuất ABI/address.
- [ ] Frontend kết nối MetaMask với contract thật.
- [ ] Demo CLI 4 người thành công.
- [ ] UI demo hoàn chỉnh với 2–4 người, hoặc nêu rõ phần không thể thử.
- [ ] Hành vi sai trạng thái, người thứ năm, timeout và số dư được kiểm thử.
- [ ] README tiếng Việt dễ hiểu, không có private key thật.
- [ ] docs/ARCHITECTURE.md có sơ đồ, mô hình dữ liệu và state machine.
- [ ] docs/CONTRACT_API.md giải thích các hàm, state và errors.
- [ ] docs/TEST_REPORT.md ghi kết quả thực nghiệm thực tế.
- [ ] docs/DEMO_GUIDE.md chuẩn bị kịch bản trình diễn.
- [ ] Không có tính năng tiền thật, nạp/rút, redeem, backend không cần thiết.

## 12. Hướng dẫn báo cáo và trình bày học phần

Yêu cầu Codex tạo tài liệu tiếng Việt, giải thích code theo mức sinh viên mới học Blockchain. Không invent số liệu benchmark hay ảnh demo. Nếu chưa thực nghiệm UI thì ghi chưa thực nghiệm.

### Đề cương báo cáo

1. **Đặt vấn đề:** Game truyền thống cần server quyết định kết quả; mục tiêu làm minh bạch quy tắc và điểm bằng smart contract.
2. **Cơ sở lý thuyết:** Blockchain Ethereum, địa chỉ ví, giao dịch, smart contract, Solidity, hash Keccak-256, Commit–Reveal, mapping/struct/enum/events, gas.
3. **Phân tích yêu cầu:** Use case người chơi, 2–4 người, điểm ảo, phòng, timeout, yêu cầu dữ liệu.
4. **Thiết kế:** Sơ đồ kiến trúc, state machine, mô hình dữ liệu, thuật toán chia/chấm bài, payout.
5. **Hiện thực:** Smart contract, giao diện web, Ethers.js, MetaMask, script triển khai.
6. **Thực nghiệm:** Môi trường, ngày chạy, compiler, các test, kết quả ván 2–4 người, bảng số dư trước/sau, screenshot/TxHash nếu có thật.
7. **Đánh giá và hạn chế:** Công khai dữ liệu, khả năng phá ván khi không reveal, phí gas, lưu secret local, không có bài ẩn hay vòng cược đầy đủ, điểm ảo có thể bị farm bằng nhiều ví.
8. **Kết luận và hướng phát triển:** Texas Hold'em đầy đủ, nguồn randomness có thể kiểm chứng, cơ chế bài bí mật, audit, UX tốt hơn (không cần hiện thực các phần nâng cao).

### Kịch bản demo khoảng 5 phút

| Thời gian | Nội dung |
|---|---|
| 0:00–0:40 | Giới thiệu đề tài, kiến trúc DApp, giới hạn 4 người |
| 0:40–1:20 | Kết nối hai hoặc bốn ví, đăng ký, xem mỗi ví có 1.000 điểm |
| 1:20–2:00 | Tạo phòng, tham gia, pot tăng, host bắt đầu |
| 2:00–3:00 | Từng người Commit; giải thích hash và giai đoạn Reveal |
| 3:00–4:00 | Từng người Reveal; hợp đồng tự xác định 3 lá/người và payout |
| 4:00–4:35 | Kiểm tra số dư, kết quả, lịch sử; minh họa test người thứ năm |
| 4:35–5:00 | Tóm tắt kiến thức, giới hạn và hướng phát triển |

### Câu hỏi bảo vệ cần chuẩn bị

- Tại sao gọi là phi tập trung? Vì luật và kết quả được thực thi bởi hợp đồng trên blockchain, không có server ứng dụng quyết định; local node chỉ mô phỏng blockchain để học tập.
- Tại sao cần MetaMask? Ký giao dịch, xác thực bằng địa chỉ ví, chọn mạng; không phải database.
- `msg.sender` dùng làm gì? Xác định địa chỉ gọi hàm, kiểm tra quyền, trừ/cộng điểm đúng người.
- `mapping`, `struct`, `enum` có vai trò gì? Mô hình người chơi/phòng và hạn chế chuyển trạng thái sai.
- Commit–Reveal hoạt động thế nào? Gửi hash trước, reveal secret sau, hợp đồng tính lại hash và kiểm tra.
- Tại sao không dùng block.timestamp sinh bài? Dễ đoán/thao túng; chỉ dùng timestamp cho deadline.
- Làm sao đảm bảo không trùng lá? Đổi chỗ các phần tử trong cùng một deck và chỉ lấy mỗi phần tử một lần.
- Nếu thắng hòa hoặc bỏ cuộc thì sao? Dùng luật chia pot xác định sẵn và timeout; không để điểm kẹt.
- Có phải trò Poker bí mật hoàn chỉnh không? Không. Là phiên bản 3 lá công khai kết quả sau reveal, mô phỏng hợp đồng. Private không đồng nghĩa dữ liệu được mã hóa.
- Làm sao kiểm tra đã nhận điểm đúng? Đọc state, event payout và invariant tổng điểm; frontend không quyết định người thắng.

## 13. Prompt để giao việc cho Codex

Sau khi đặt file này ở thư mục gốc repository, gửi prompt dưới đây cho Codex:

```text
Read POKER_DAPP_PROJECT_SPEC.md completely and implement the entire
Decentralized Poker Mini DApp exactly according to this specification.

This is a university end-of-course project, not a production gambling
application. Support 2–4 players per room, use simulated non-redeemable
points only, and prioritize correctness, readability and a working local
demo.

Begin by inspecting the existing repository and available tools, then
create IMPLEMENTATION_PLAN.md and PROGRESS.md. Implement each phase in
section 11 sequentially. Write the Solidity smart contract, its tests,
local deployment and four-player CLI demo, then the real React/MetaMask
frontend. Connect all UI actions to the actual local smart contract.
Do not use mock data to claim that a game works.

Run the required compile, automated tests, frontend build/lint and local
integration demo. Fix errors before moving to the next phase. Record
the real commands and results. If an environment limitation prevents
testing something, state it explicitly; never fabricate test results.

Do not introduce real-money betting, private keys, paid services, a
backend database, or mainnet deployment. Follow repository instructions
and preserve unrelated files.

Create the Vietnamese README and all documents listed in the spec,
including architecture, contract API, actual test report and demo guide.
At the end, summarize the implementation, changed files, verified
results, known limitations and exact commands I can run to reproduce
the project. Continue autonomously within the specified scope; ask
only if a genuine blocker or destructive/irreversible decision arises.
```

---

## Tiêu chuẩn chốt phiên bản

**Poker Mini DApp: tối đa 4 người/phòng, tối thiểu 2, 3 lá bài/người, 52 lá không trùng, 1.000 điểm khởi tạo, 10 điểm/ván, Commit–Reveal, timeout, xử lý thắng/hòa bằng Solidity, React + MetaMask và Hardhat local.**

Phiên bản này ưu tiên bài thi dễ triển khai và dễ giải thích. Không coi đây là một hợp đồng đã audit hoặc triển khai sử dụng tài sản có giá trị.
