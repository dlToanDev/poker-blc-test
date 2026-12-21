// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {PokerHand} from "./libraries/PokerHand.sol";

/**
 * @title Poker
 * @notice Hợp đồng thông minh cho game bài Texas Hold'em Poker phi tập trung (2-4 người chơi, điểm ảo).
 * @dev Luồng đầy đủ:
 *      Waiting -> Committing -> Revealing (chia 2 lá riêng/người + 5 lá bài chung bằng Fisher-Yates)
 *      -> PreFlop (0 lá chung) -> Flop (3 lá chung) -> Turn (4 lá chung) -> River (5 lá chung)
 *      -> Showdown (chấm bộ 5 lá mạnh nhất từ 7 lá, đủ 9 hạng bài Texas Hold'em) hoặc FoldWin.
 *      Hỗ trợ đầy đủ Check / Call / Raise / Fold và cơ chế Timeout cho mọi giai đoạn.
 */
contract Poker {
    // =========================================================================
    // Hằng số nghiệp vụ
    // =========================================================================

    uint256 public constant INITIAL_POINTS = 1000;
    uint256 public constant BET = 10;          // Phí vào bàn (Ante cố định 10 điểm/người)
    uint256 public constant MIN_RAISE = 10;    // Mức tố tối thiểu mỗi lần Raise
    uint8 public constant MIN_PLAYERS = 2;
    uint8 public constant MAX_PLAYERS = 4;
    uint8 public constant DECK_SIZE = 52;
    uint8 public constant HOLE_SIZE = 2;
    uint8 public constant BOARD_SIZE = 5;

    uint256 public constant WAITING_TIMEOUT = 10 minutes;
    uint256 public constant COMMIT_TIMEOUT = 3 minutes;
    uint256 public constant REVEAL_TIMEOUT = 3 minutes;
    uint256 public constant TURN_TIMEOUT = 2 minutes;
    uint256 public constant MAX_ROOMS_PAGE_LIMIT = 20;

    // =========================================================================
    // Kiểu dữ liệu
    // =========================================================================

    enum GameState {
        Waiting,     // 0: Phòng chờ
        Committing,  // 1: Gửi cam kết hash
        Revealing,   // 2: Công khai secret -> chia 2 lá riêng + 5 lá chung -> PreFlop
        PreFlop,     // 3: Vòng cược 1 (0 lá chung mở)
        Flop,        // 4: Vòng cược 2 (3 lá chung mở)
        Turn,        // 5: Vòng cược 3 (4 lá chung mở)
        River,       // 6: Vòng cược 4 (5 lá chung mở)
        Finished,    // 7: Đã phân định thắng thua (Showdown / FoldWin)
        Cancelled    // 8: Đã hủy (HostCancelled / WaitingTimeout / CommitTimeout / RevealTimeout)
    }

    enum FinishReason {
        None,            // 0
        Showdown,        // 1: Lật bài so 5/7 lá mạnh nhất
        FoldWin,         // 2: Tất cả đối thủ đã bỏ bài (Fold)
        HostCancelled,   // 3: Chủ phòng hủy phòng chờ
        WaitingTimeout,  // 4: Hết hạn chờ phòng
        CommitTimeout,   // 5: Hết hạn giai đoạn Commit
        RevealTimeout    // 6: Hết hạn giai đoạn Reveal
    }

    enum BetAction {
        Check,
        Call,
        Raise,
        Fold
    }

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
        uint8[2] holeCards;
        uint256 streetBet;
        uint256 totalBet;
        bool hasActed;
        bool folded;
        bool isAllIn;
        uint256 score;
        uint8 handCategory;
        uint256 payout;
    }

    struct Room {
        uint256 id;
        address host;
        GameState state;
        FinishReason finishReason;
        uint256 pot;
        uint256 totalPot;
        uint256 currentBet;
        uint256 deadline;
        uint8 playerCount;
        uint8 commitCount;
        uint8 revealCount;
        uint8 currentTurnSeat;
        uint8 revealedBoardCount;
        uint8[5] communityCards;
        Seat[4] seats;
        uint8 winnerCount;
        address[4] winners;
    }

    struct RoomView {
        uint256 id;
        address host;
        GameState state;
        FinishReason finishReason;
        uint256 pot;
        uint256 totalPot;
        uint256 currentBet;
        uint256 deadline;
        uint8 playerCount;
        uint8 commitCount;
        uint8 revealCount;
        uint8 currentTurnSeat;
        uint8 revealedBoardCount;
        uint8[5] communityCards;
        uint8 winnerCount;
        address[4] winners;
    }

    struct PlayerView {
        bool registered;
        uint256 balance;
        uint256 gamesPlayed;
        uint256 gamesWon;
        uint256 activeRoomId;
    }

    // =========================================================================
    // Trạng thái lưu trữ
    // =========================================================================

    mapping(address => Player) public players;
    mapping(address => uint256) public activeRoom;
    mapping(uint256 => Room) private rooms;
    uint256 public roomCount;

    // =========================================================================
    // Lỗi tùy chỉnh (Custom Errors)
    // =========================================================================

    error PlayerNotRegistered();
    error AlreadyRegistered();
    error InsufficientPoints();
    error RoomNotFound();
    error RoomFull();
    error AlreadyInRoom();
    error NotMember();
    error NotHost();
    error HostCannotLeave();
    error NotEnoughPlayers();
    error InvalidState();
    error DeadlinePassed();
    error DeadlineNotReached();
    error InvalidCommitment();
    error AlreadyCommitted();
    error NotCommitted();
    error AlreadyRevealed();
    error InvalidSecret();
    error InvalidPagination();
    error NotYourTurn();
    error MustCallOrFold();
    error NothingToCall();
    error InvalidRaise();
    error RaiseExceedsTableCap();

    // =========================================================================
    // Sự kiện (Events)
    // =========================================================================

    event PlayerRegistered(address indexed player);
    event RoomCreated(uint256 indexed roomId, address indexed host);
    event PlayerJoined(uint256 indexed roomId, address indexed player);
    event PlayerLeft(uint256 indexed roomId, address indexed player);
    event GameStarted(uint256 indexed roomId, uint8 playerCount);
    event SeedCommitted(uint256 indexed roomId, address indexed player);
    event RevealPhaseStarted(uint256 indexed roomId, uint256 deadline);
    event SeedRevealed(uint256 indexed roomId, address indexed player);
    event StreetAdvanced(uint256 indexed roomId, GameState newState, uint8 revealedBoardCount);
    event PlayerAction(
        uint256 indexed roomId,
        address indexed player,
        BetAction action,
        uint256 amount,
        uint256 newPot
    );
    event GameFinished(uint256 indexed roomId, address[] winners, uint256 pot, FinishReason reason);
    event RoomCancelled(uint256 indexed roomId, FinishReason reason);
    event Payout(uint256 indexed roomId, address indexed player, uint256 amount);

    // =========================================================================
    // Đăng ký người chơi
    // =========================================================================

    function register() external {
        if (players[msg.sender].registered) {
            revert AlreadyRegistered();
        }
        players[msg.sender] = Player({
            registered: true,
            balance: INITIAL_POINTS,
            gamesPlayed: 0,
            gamesWon: 0
        });
        emit PlayerRegistered(msg.sender);
    }

    // =========================================================================
    // Quản lý phòng (Waiting -> Committing / Cancelled)
    // =========================================================================

    function createRoom() external returns (uint256 roomId) {
        Player storage p = players[msg.sender];
        if (!p.registered) revert PlayerNotRegistered();
        if (activeRoom[msg.sender] != 0) revert AlreadyInRoom();
        if (p.balance < BET) revert InsufficientPoints();

        p.balance -= BET;
        roomId = ++roomCount;

        Room storage room = rooms[roomId];
        room.id = roomId;
        room.host = msg.sender;
        room.state = GameState.Waiting;
        room.finishReason = FinishReason.None;
        room.pot = BET;
        room.totalPot = BET;
        room.deadline = block.timestamp + WAITING_TIMEOUT;
        room.playerCount = 1;
        room.seats[0].player = msg.sender;
        room.seats[0].totalBet = BET;

        activeRoom[msg.sender] = roomId;
        emit RoomCreated(roomId, msg.sender);
    }

    function joinRoom(uint256 roomId) external {
        Room storage room = _getExistingRoom(roomId);
        Player storage p = players[msg.sender];
        if (!p.registered) revert PlayerNotRegistered();
        if (room.state != GameState.Waiting) revert InvalidState();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();
        if (activeRoom[msg.sender] != 0) revert AlreadyInRoom();
        if (room.playerCount >= MAX_PLAYERS) revert RoomFull();
        if (p.balance < BET) revert InsufficientPoints();

        p.balance -= BET;
        room.pot += BET;
        room.totalPot += BET;
        uint8 idx = room.playerCount;
        room.seats[idx].player = msg.sender;
        room.seats[idx].totalBet = BET;
        room.playerCount = idx + 1;

        activeRoom[msg.sender] = roomId;
        emit PlayerJoined(roomId, msg.sender);
    }

    function leaveRoom(uint256 roomId) external {
        Room storage room = _getExistingRoom(roomId);
        if (room.state != GameState.Waiting) revert InvalidState();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();
        if (msg.sender == room.host) revert HostCannotLeave();

        (bool found, uint8 seatIndex) = _findSeat(room, msg.sender);
        if (!found) revert NotMember();

        uint8 lastIndex = room.playerCount - 1;
        for (uint8 i = seatIndex; i < lastIndex; i++) {
            room.seats[i] = room.seats[i + 1];
        }
        delete room.seats[lastIndex];
        room.playerCount = lastIndex;

        room.pot -= BET;
        room.totalPot -= BET;
        if (activeRoom[msg.sender] == roomId) {
            activeRoom[msg.sender] = 0;
        }
        players[msg.sender].balance += BET;

        emit PlayerLeft(roomId, msg.sender);
        emit Payout(roomId, msg.sender, BET);
    }

    function cancelWaiting(uint256 roomId) external {
        Room storage room = _getExistingRoom(roomId);
        if (room.state != GameState.Waiting) revert InvalidState();

        FinishReason reason;
        if (block.timestamp < room.deadline) {
            if (msg.sender != room.host) revert NotHost();
            reason = FinishReason.HostCancelled;
        } else {
            reason = FinishReason.WaitingTimeout;
        }

        uint256 potSnapshot = room.pot;
        room.totalPot = potSnapshot;
        room.pot = 0;
        room.state = GameState.Cancelled;
        room.finishReason = reason;

        uint8 count = room.playerCount;
        for (uint8 i = 0; i < count; i++) {
            address member = room.seats[i].player;
            room.seats[i].payout = BET;
            players[member].balance += BET;
            emit Payout(roomId, member, BET);
        }

        _releaseActiveRooms(room);
        emit RoomCancelled(roomId, reason);
    }

    function startGame(uint256 roomId) external {
        Room storage room = _getExistingRoom(roomId);
        if (room.state != GameState.Waiting) revert InvalidState();
        if (msg.sender != room.host) revert NotHost();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();
        if (room.playerCount < MIN_PLAYERS) revert NotEnoughPlayers();

        room.state = GameState.Committing;
        room.deadline = block.timestamp + COMMIT_TIMEOUT;

        emit GameStarted(roomId, room.playerCount);
    }

    // =========================================================================
    // Commit - Reveal -> Chia bài Texas Hold'em & Vào vòng cược PreFlop
    // =========================================================================

    function commitSeed(uint256 roomId, bytes32 commitment) external {
        Room storage room = _getExistingRoom(roomId);
        if (room.state != GameState.Committing) revert InvalidState();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();
        if (commitment == bytes32(0)) revert InvalidCommitment();

        (bool found, uint8 seatIndex) = _findSeat(room, msg.sender);
        if (!found) revert NotMember();

        Seat storage seat = room.seats[seatIndex];
        if (seat.hasCommitted) revert AlreadyCommitted();

        seat.commitment = commitment;
        seat.hasCommitted = true;
        room.commitCount += 1;

        emit SeedCommitted(roomId, msg.sender);

        if (room.commitCount == room.playerCount) {
            room.state = GameState.Revealing;
            room.deadline = block.timestamp + REVEAL_TIMEOUT;
            emit RevealPhaseStarted(roomId, room.deadline);
        }
    }

    function revealSeed(uint256 roomId, bytes32 secret) external {
        Room storage room = _getExistingRoom(roomId);
        if (room.state != GameState.Revealing) revert InvalidState();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();

        (bool found, uint8 seatIndex) = _findSeat(room, msg.sender);
        if (!found) revert NotMember();

        Seat storage seat = room.seats[seatIndex];
        if (!seat.hasCommitted) revert NotCommitted();
        if (seat.hasRevealed) revert AlreadyRevealed();

        bytes32 expected = computeCommitment(roomId, msg.sender, secret);
        if (expected != seat.commitment) revert InvalidSecret();

        seat.seed = secret;
        seat.hasRevealed = true;
        room.revealCount += 1;

        emit SeedRevealed(roomId, msg.sender);

        if (room.revealCount == room.playerCount) {
            _dealAndStartPreFlop(room);
        }
    }

    // =========================================================================
    // Vòng cược Texas Hold'em (Check / Call / Raise / Fold)
    // =========================================================================

    /// @notice Xem bài (Check) khi chưa có ai tố cao hơn mức cược hiện tại của bạn trong vòng này.
    function check(uint256 roomId) external {
        Room storage room = _getBettingRoom(roomId);
        uint8 seatIdx = _requireCurrentTurn(room);
        Seat storage seat = room.seats[seatIdx];

        if (seat.streetBet != room.currentBet) revert MustCallOrFold();

        seat.hasActed = true;
        emit PlayerAction(roomId, msg.sender, BetAction.Check, 0, room.pot);
        _advanceTurnOrStreet(room);
    }

    /// @notice Theo cược (Call) bằng đúng mức cược cao nhất của vòng hiện tại.
    function call(uint256 roomId) external {
        Room storage room = _getBettingRoom(roomId);
        uint8 seatIdx = _requireCurrentTurn(room);
        Seat storage seat = room.seats[seatIdx];

        if (room.currentBet <= seat.streetBet) revert NothingToCall();
        uint256 toCall = room.currentBet - seat.streetBet;

        Player storage p = players[msg.sender];
        if (p.balance < toCall) revert InsufficientPoints();

        p.balance -= toCall;
        room.pot += toCall;
        room.totalPot += toCall;
        seat.streetBet = room.currentBet;
        seat.totalBet += toCall;
        if (p.balance == 0) {
            seat.isAllIn = true;
        }
        seat.hasActed = true;

        emit PlayerAction(roomId, msg.sender, BetAction.Call, toCall, room.pot);
        _advanceTurnOrStreet(room);
    }

    /// @notice Tố thêm `raiseBy` điểm trên mức cược hiện tại (tối thiểu MIN_RAISE = 10 điểm).
    function raise(uint256 roomId, uint256 raiseBy) external {
        Room storage room = _getBettingRoom(roomId);
        uint8 seatIdx = _requireCurrentTurn(room);
        if (raiseBy < MIN_RAISE) revert InvalidRaise();

        uint256 maxRaise = _computeMaxRaise(room);
        if (raiseBy > maxRaise) revert RaiseExceedsTableCap();

        Seat storage seat = room.seats[seatIdx];
        uint256 newBet = room.currentBet + raiseBy;
        uint256 toPay = newBet - seat.streetBet;

        Player storage p = players[msg.sender];
        if (p.balance < toPay) revert InsufficientPoints();

        p.balance -= toPay;
        room.pot += toPay;
        room.totalPot += toPay;
        seat.streetBet = newBet;
        seat.totalBet += toPay;
        if (p.balance == 0) {
            seat.isAllIn = true;
        }
        room.currentBet = newBet;

        // Reset trạng thái hành động của các ghế còn lại để mọi người có quyền phản hồi lệnh tố
        uint8 count = room.playerCount;
        for (uint8 i = 0; i < count; i++) {
            if (i != seatIdx && !room.seats[i].folded && !room.seats[i].isAllIn) {
                room.seats[i].hasActed = false;
            }
        }
        seat.hasActed = true;

        emit PlayerAction(roomId, msg.sender, BetAction.Raise, toPay, room.pot);
        _advanceTurnOrStreet(room);
    }

    /// @notice Bỏ bài (Fold). Nếu chỉ còn 1 người chưa bỏ bài, người đó thắng ngay toàn bộ Pot.
    function fold(uint256 roomId) external {
        Room storage room = _getBettingRoom(roomId);
        uint8 seatIdx = _requireCurrentTurn(room);
        _applyFold(room, seatIdx);
    }

    // =========================================================================
    // Xử lý hết hạn (Commit / Reveal / Lượt cược bị treo)
    // =========================================================================

    function claimTimeout(uint256 roomId) external {
        Room storage room = _getExistingRoom(roomId);
        if (block.timestamp < room.deadline) revert DeadlineNotReached();

        // Nếu đang ở vòng cược và người tới lượt quá hạn 2 phút -> tự động Fold người đó
        if (_isBettingState(room.state)) {
            _applyFold(room, room.currentTurnSeat);
            return;
        }

        bool isCommitPhase = room.state == GameState.Committing;
        bool isRevealPhase = room.state == GameState.Revealing;
        if (!isCommitPhase && !isRevealPhase) revert InvalidState();

        FinishReason reason = isCommitPhase
            ? FinishReason.CommitTimeout
            : FinishReason.RevealTimeout;

        uint8 count = room.playerCount;
        uint8[4] memory recipients;
        uint8 recipientCount = 0;

        for (uint8 i = 0; i < count; i++) {
            bool completed = isCommitPhase
                ? room.seats[i].hasCommitted
                : room.seats[i].hasRevealed;
            if (completed) {
                recipients[recipientCount] = i;
                recipientCount++;
            }
        }

        if (recipientCount == 0) {
            for (uint8 i = 0; i < count; i++) {
                recipients[i] = i;
            }
            recipientCount = count;
        }

        uint256 potSnapshot = room.pot;
        room.totalPot = potSnapshot;
        room.pot = 0;
        room.state = GameState.Cancelled;
        room.finishReason = reason;

        _distributePot(room, recipients, recipientCount, potSnapshot, false);
        _releaseActiveRooms(room);

        emit RoomCancelled(roomId, reason);
    }

    // =========================================================================
    // Hàm đọc dữ liệu (Read-only Getters)
    // =========================================================================

    function getRoom(uint256 roomId) external view returns (RoomView memory) {
        Room storage room = _getExistingRoom(roomId);
        return _toRoomView(room);
    }

    function getSeats(uint256 roomId) external view returns (Seat[4] memory) {
        Room storage room = _getExistingRoom(roomId);
        return room.seats;
    }

    function getPlayer(address account) external view returns (PlayerView memory) {
        Player storage p = players[account];
        return PlayerView({
            registered: p.registered,
            balance: p.balance,
            gamesPlayed: p.gamesPlayed,
            gamesWon: p.gamesWon,
            activeRoomId: activeRoom[account]
        });
    }

    function getRooms(uint256 offset, uint256 limit) external view returns (RoomView[] memory) {
        if (limit == 0 || limit > MAX_ROOMS_PAGE_LIMIT) {
            revert InvalidPagination();
        }
        if (offset >= roomCount) {
            return new RoomView[](0);
        }

        uint256 remaining = roomCount - offset;
        uint256 count = remaining < limit ? remaining : limit;
        RoomView[] memory result = new RoomView[](count);

        for (uint256 i = 0; i < count; i++) {
            result[i] = _toRoomView(rooms[offset + i + 1]);
        }
        return result;
    }

    /// @notice Trả về mức `raiseBy` tối đa hợp lệ cho người đang tới lượt (0 nếu không thể Raise thêm).
    function getMaxRaise(uint256 roomId) external view returns (uint256) {
        Room storage room = _getExistingRoom(roomId);
        if (!_isBettingState(room.state)) return 0;
        return _computeMaxRaise(room);
    }

    function computeCommitment(
        uint256 roomId,
        address player,
        bytes32 secret
    ) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), roomId, player, secret));
    }

    // =========================================================================
    // Hàm nội bộ
    // =========================================================================

    function _dealAndStartPreFlop(Room storage room) internal {
        uint8 count = room.playerCount;
        bytes32[] memory seeds = new bytes32[](count);
        for (uint8 i = 0; i < count; i++) {
            seeds[i] = room.seats[i].seed;
        }

        bytes32 finalSeed = keccak256(abi.encode(block.chainid, address(this), room.id, seeds));
        (uint8[2][4] memory holeCards, uint8[5] memory board) = PokerHand.dealHoldem(finalSeed, count);

        for (uint8 i = 0; i < count; i++) {
            room.seats[i].holeCards = holeCards[i];
            if (players[room.seats[i].player].balance == 0) {
                room.seats[i].isAllIn = true;
            }
        }
        room.communityCards = board;
        _enterBettingStreet(room, GameState.PreFlop, 0);
    }

    function _enterBettingStreet(
        Room storage room,
        GameState nextState,
        uint8 boardCount
    ) internal {
        room.state = nextState;
        room.revealedBoardCount = boardCount;
        room.currentBet = 0;

        uint8 count = room.playerCount;
        uint8 canActCount = 0;
        uint8 firstActor = 0;
        bool foundFirst = false;

        for (uint8 i = 0; i < count; i++) {
            room.seats[i].streetBet = 0;
            room.seats[i].hasActed = false;
            if (!room.seats[i].folded && !room.seats[i].isAllIn) {
                canActCount++;
                if (!foundFirst) {
                    firstActor = i;
                    foundFirst = true;
                }
            }
        }

        emit StreetAdvanced(room.id, nextState, boardCount);

        // Nếu chỉ còn 0 hoặc 1 người còn điểm để cược (những người khác đã All-in) -> mở đủ 5 lá và Showdown ngay
        if (canActCount <= 1) {
            _settleShowdown(room);
            return;
        }

        room.currentTurnSeat = firstActor;
        room.deadline = block.timestamp + TURN_TIMEOUT;
    }

    function _applyFold(Room storage room, uint8 seatIdx) internal {
        Seat storage seat = room.seats[seatIdx];
        seat.folded = true;
        seat.hasActed = true;
        emit PlayerAction(room.id, seat.player, BetAction.Fold, 0, room.pot);

        uint8 count = room.playerCount;
        uint8 activeCount = 0;
        uint8 lastActiveSeat = 0;
        for (uint8 i = 0; i < count; i++) {
            if (!room.seats[i].folded) {
                activeCount++;
                lastActiveSeat = i;
            }
        }

        if (activeCount == 1) {
            _settleFoldWin(room, lastActiveSeat);
            return;
        }

        _advanceTurnOrStreet(room);
    }

    function _advanceTurnOrStreet(Room storage room) internal {
        uint8 count = room.playerCount;
        uint8 start = room.currentTurnSeat;

        for (uint8 offset = 1; offset <= count; offset++) {
            uint8 idx = (start + offset) % count;
            Seat storage s = room.seats[idx];
            if (!s.folded && !s.isAllIn && (!s.hasActed || s.streetBet < room.currentBet)) {
                room.currentTurnSeat = idx;
                room.deadline = block.timestamp + TURN_TIMEOUT;
                return;
            }
        }

        // Tất cả người chưa bỏ bài đều đã hành động và theo kịp currentBet -> sang vòng tiếp theo
        if (room.state == GameState.PreFlop) {
            _enterBettingStreet(room, GameState.Flop, 3);
        } else if (room.state == GameState.Flop) {
            _enterBettingStreet(room, GameState.Turn, 4);
        } else if (room.state == GameState.Turn) {
            _enterBettingStreet(room, GameState.River, 5);
        } else {
            _settleShowdown(room);
        }
    }

    function _settleFoldWin(Room storage room, uint8 winnerSeatIdx) internal {
        uint8[4] memory winnerSeats;
        winnerSeats[0] = winnerSeatIdx;
        room.winners[0] = room.seats[winnerSeatIdx].player;
        room.winnerCount = 1;

        uint256 potSnapshot = room.pot;
        room.totalPot = potSnapshot;
        room.pot = 0;
        room.state = GameState.Finished;
        room.finishReason = FinishReason.FoldWin;

        _distributePot(room, winnerSeats, 1, potSnapshot, true);

        uint8 count = room.playerCount;
        for (uint8 i = 0; i < count; i++) {
            players[room.seats[i].player].gamesPlayed += 1;
        }
        _releaseActiveRooms(room);

        address[] memory winnersList = new address[](1);
        winnersList[0] = room.winners[0];
        emit GameFinished(room.id, winnersList, potSnapshot, FinishReason.FoldWin);
    }

    function _settleShowdown(Room storage room) internal {
        uint8 count = room.playerCount;
        room.revealedBoardCount = BOARD_SIZE;

        uint256 maxScore = 0;
        for (uint8 i = 0; i < count; i++) {
            if (room.seats[i].folded) continue;
            (uint256 score, uint8 category) = PokerHand.evaluateBestOf7(
                room.seats[i].holeCards,
                room.communityCards
            );
            room.seats[i].score = score;
            room.seats[i].handCategory = category;
            if (score > maxScore) {
                maxScore = score;
            }
        }

        uint8[4] memory winnerSeats;
        uint8 wCount = 0;
        for (uint8 i = 0; i < count; i++) {
            if (!room.seats[i].folded && room.seats[i].score == maxScore) {
                winnerSeats[wCount] = i;
                room.winners[wCount] = room.seats[i].player;
                wCount++;
            }
        }
        room.winnerCount = wCount;

        uint256 potSnapshot = room.pot;
        room.totalPot = potSnapshot;
        room.pot = 0;
        room.state = GameState.Finished;
        room.finishReason = FinishReason.Showdown;

        _distributePot(room, winnerSeats, wCount, potSnapshot, true);

        for (uint8 i = 0; i < count; i++) {
            players[room.seats[i].player].gamesPlayed += 1;
        }
        _releaseActiveRooms(room);

        address[] memory winnersList = new address[](wCount);
        for (uint8 i = 0; i < wCount; i++) {
            winnersList[i] = room.winners[i];
        }
        emit GameFinished(room.id, winnersList, potSnapshot, FinishReason.Showdown);
    }

    function _computeMaxRaise(Room storage room) internal view returns (uint256) {
        uint256 minCap = type(uint256).max;
        uint8 count = room.playerCount;
        for (uint8 i = 0; i < count; i++) {
            if (room.seats[i].folded) continue;
            uint256 seatCap = room.seats[i].streetBet + players[room.seats[i].player].balance;
            if (seatCap < minCap) {
                minCap = seatCap;
            }
        }
        if (minCap == type(uint256).max || minCap <= room.currentBet) {
            return 0;
        }
        return minCap - room.currentBet;
    }

    function _distributePot(
        Room storage room,
        uint8[4] memory seatIndices,
        uint8 recipientCount,
        uint256 potSnapshot,
        bool countAsWin
    ) internal {
        uint256[] memory payouts = PokerHand.computePayouts(potSnapshot, recipientCount);

        for (uint8 i = 0; i < recipientCount; i++) {
            uint8 sIdx = seatIndices[i];
            uint256 amount = payouts[i];
            address recipient = room.seats[sIdx].player;
            room.seats[sIdx].payout = amount;
            players[recipient].balance += amount;
            if (countAsWin) {
                players[recipient].gamesWon += 1;
            }
            emit Payout(room.id, recipient, amount);
        }
    }

    function _releaseActiveRooms(Room storage room) internal {
        uint8 count = room.playerCount;
        uint256 roomId = room.id;
        for (uint8 i = 0; i < count; i++) {
            address member = room.seats[i].player;
            if (activeRoom[member] == roomId) {
                activeRoom[member] = 0;
            }
        }
    }

    function _isBettingState(GameState st) internal pure returns (bool) {
        return st == GameState.PreFlop ||
            st == GameState.Flop ||
            st == GameState.Turn ||
            st == GameState.River;
    }

    function _getBettingRoom(uint256 roomId) internal view returns (Room storage room) {
        room = _getExistingRoom(roomId);
        if (!_isBettingState(room.state)) revert InvalidState();
        if (block.timestamp >= room.deadline) revert DeadlinePassed();
    }

    function _requireCurrentTurn(Room storage room) internal view returns (uint8 seatIdx) {
        seatIdx = room.currentTurnSeat;
        if (room.seats[seatIdx].player != msg.sender) {
            (bool found, ) = _findSeat(room, msg.sender);
            if (!found) revert NotMember();
            revert NotYourTurn();
        }
    }

    function _getExistingRoom(uint256 roomId) internal view returns (Room storage room) {
        if (roomId == 0 || roomId > roomCount) {
            revert RoomNotFound();
        }
        return rooms[roomId];
    }

    function _findSeat(Room storage room, address account) internal view returns (bool found, uint8 index) {
        uint8 count = room.playerCount;
        for (uint8 i = 0; i < count; i++) {
            if (room.seats[i].player == account) {
                return (true, i);
            }
        }
        return (false, 0);
    }

    function _toRoomView(Room storage room) internal view returns (RoomView memory) {
        return RoomView({
            id: room.id,
            host: room.host,
            state: room.state,
            finishReason: room.finishReason,
            pot: room.pot,
            totalPot: room.totalPot,
            currentBet: room.currentBet,
            deadline: room.deadline,
            playerCount: room.playerCount,
            commitCount: room.commitCount,
            revealCount: room.revealCount,
            currentTurnSeat: room.currentTurnSeat,
            revealedBoardCount: room.revealedBoardCount,
            communityCards: room.communityCards,
            winnerCount: room.winnerCount,
            winners: room.winners
        });
    }
}
