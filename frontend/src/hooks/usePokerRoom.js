import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  getReadContract,
  normalizeRoom,
  normalizeSeats
} from "../lib/pokerContract.js";
import { GAME_STATE, isBettingState } from "../lib/cardUtils.js";
import { removeLocalSecret } from "../lib/commitment.js";
import { parseContractError } from "../lib/errors.js";

export function usePokerRoom({
  roomId,
  provider,
  account,
  isCorrectNetwork,
  contractDeployed
}) {
  const [room, setRoom] = useState(null);
  const [seats, setSeats] = useState([]);
  const [maxRaise, setMaxRaise] = useState(0);
  const [chainNow, setChainNow] = useState(() => Math.floor(Date.now() / 1000));
  const [clockOffsetSec, setClockOffsetSec] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const seqRef = useRef(0);

  const fetchRoom = useCallback(async () => {
    if (!roomId || !provider || !isCorrectNetwork || !contractDeployed) {
      return;
    }

    const seq = ++seqRef.current;
    setIsLoading(true);
    try {
      const contract = getReadContract(provider);
      const [rawRoom, rawSeats, latestBlock] = await Promise.all([
        contract.getRoom(roomId),
        contract.getSeats(roomId),
        provider.getBlock("latest")
      ]);

      if (seq !== seqRef.current) return;

      const normRoom = normalizeRoom(rawRoom);
      const normSeats = normalizeSeats(rawSeats, normRoom.playerCount);

      let nextMaxRaise = 0;
      if (isBettingState(normRoom.state)) {
        nextMaxRaise = Number(await contract.getMaxRaise(roomId));
        if (seq !== seqRef.current) return;
      }

      const localSec = Math.floor(Date.now() / 1000);
      const blockSec = latestBlock ? Number(latestBlock.timestamp) : localSec;

      setRoom(normRoom);
      setSeats(normSeats);
      setMaxRaise(nextMaxRaise);
      setClockOffsetSec(blockSec - localSec);
      setChainNow(blockSec);
      setError("");

      if (
        account &&
        (normRoom.state === GAME_STATE.FINISHED || normRoom.state === GAME_STATE.CANCELLED)
      ) {
        removeLocalSecret(EXPECTED_CHAIN_ID, CONTRACT_ADDRESS, normRoom.id, account);
      }
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(parseContractError(err));
    } finally {
      if (seq === seqRef.current) {
        setIsLoading(false);
      }
    }
  }, [roomId, provider, account, isCorrectNetwork, contractDeployed]);

  useEffect(() => {
    setRoom(null);
    setSeats([]);
    setMaxRaise(0);
    setError("");
  }, [roomId]);

  useEffect(() => {
    if (!roomId || !provider || !isCorrectNetwork || !contractDeployed) {
      return undefined;
    }

    fetchRoom();

    const pollTimer = setInterval(() => {
      fetchRoom();
    }, 2200);

    const contract = getReadContract(provider);
    const onRoomEvent = (eventRoomId) => {
      if (Number(eventRoomId) === Number(roomId)) {
        fetchRoom();
      }
    };

    const eventNames = [
      "PlayerJoined",
      "PlayerLeft",
      "GameStarted",
      "SeedCommitted",
      "RevealPhaseStarted",
      "SeedRevealed",
      "StreetAdvanced",
      "PlayerAction",
      "GameFinished",
      "RoomCancelled"
    ];

    for (const evt of eventNames) {
      contract.on(evt, onRoomEvent);
    }

    return () => {
      clearInterval(pollTimer);
      for (const evt of eventNames) {
        contract.off(evt, onRoomEvent);
      }
    };
  }, [roomId, provider, isCorrectNetwork, contractDeployed, fetchRoom]);

  useEffect(() => {
    const tick = setInterval(() => {
      setChainNow(Math.floor(Date.now() / 1000) + clockOffsetSec);
    }, 1000);
    return () => clearInterval(tick);
  }, [clockOffsetSec]);

  return {
    room,
    seats,
    maxRaise,
    chainNow,
    isLoading,
    error,
    refreshRoom: fetchRoom
  };
}
