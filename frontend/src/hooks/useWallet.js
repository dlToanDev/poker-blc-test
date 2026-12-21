import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserProvider, JsonRpcProvider } from "ethers";
import {
  EXPECTED_CHAIN_HEX,
  EXPECTED_CHAIN_ID,
  EXPECTED_NETWORK_NAME,
  EXPECTED_RPC_URL,
  getReadContract,
  isContractDeployed,
  normalizePlayer
} from "../lib/pokerContract.js";
import { parseContractError } from "../lib/errors.js";

const EMPTY_PLAYER = {
  registered: false,
  balance: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  activeRoomId: 0
};

function parseChainIdSafely(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed =
      trimmed.startsWith("0x") || trimmed.startsWith("0X")
        ? Number.parseInt(trimmed, 16)
        : Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

// Tạo provider đọc trực tiếp tới Hardhat Local RPC để tránh lỗi cache RPC của MetaMask trên localhost
function createLocalRpcProvider() {
  return new JsonRpcProvider(EXPECTED_RPC_URL, EXPECTED_CHAIN_ID, {
    staticNetwork: true
  });
}

export function useWallet() {
  const [hasMetaMask, setHasMetaMask] = useState(() => Boolean(window.ethereum));
  const [readProvider, setReadProvider] = useState(null);
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [contractDeployed, setContractDeployed] = useState(false);
  const [localNodeOnline, setLocalNodeOnline] = useState(false);
  const [hasGasEth, setHasGasEth] = useState(true);
  const [player, setPlayer] = useState(EMPTY_PLAYER);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingPlayer, setIsLoadingPlayer] = useState(false);
  const [walletError, setWalletError] = useState("");

  const seqRef = useRef(0);
  const isCorrectNetwork = chainId === EXPECTED_CHAIN_ID;

  const probeLocalReadProvider = useCallback(async () => {
    try {
      const rpc = createLocalRpcProvider();
      const deployed = await isContractDeployed(rpc);
      return { rpc, online: true, deployed };
    } catch {
      return { rpc: null, online: false, deployed: false };
    }
  }, []);

  const syncWalletState = useCallback(
    async (requestedAccount = null, silent = true) => {
      const ethereum = window.ethereum;
      const reqId = ++seqRef.current;
      setIsLoadingPlayer(true);

      // Luôn kiểm tra trực tiếp Hardhat Local RPC cho thao tác đọc
      const localProbe = await probeLocalReadProvider();
      if (reqId !== seqRef.current) return;

      setReadProvider(localProbe.rpc);
      setLocalNodeOnline(localProbe.online);
      setContractDeployed(localProbe.deployed);

      if (!ethereum) {
        setHasMetaMask(false);
        setAccount(null);
        setChainId(null);
        setHasGasEth(true);
        setPlayer(EMPTY_PLAYER);
        setIsLoadingPlayer(false);
        return;
      }

      setHasMetaMask(true);

      try {
        let rawChainId = null;
        try {
          rawChainId = await ethereum.request({ method: "eth_chainId" });
        } catch {
          rawChainId = ethereum.chainId || null;
        }
        const nextChainId = parseChainIdSafely(rawChainId);

        let nextAccount = requestedAccount;
        if (nextAccount === null) {
          try {
            const accounts = await ethereum.request({ method: "eth_accounts" });
            nextAccount = accounts && accounts.length > 0 ? accounts[0] : null;
          } catch {
            nextAccount = null;
          }
        }

        if (reqId !== seqRef.current) return;

        setChainId(nextChainId);
        setAccount(nextAccount);

        if (!nextAccount || nextChainId !== EXPECTED_CHAIN_ID || !localProbe.rpc) {
          setPlayer(EMPTY_PLAYER);
          setHasGasEth(true);
          setWalletError("");
          return;
        }

        // Kiểm tra số dư ETH test để cảnh báo nếu ví chưa được import từ Hardhat node
        try {
          const ethBal = await localProbe.rpc.getBalance(nextAccount);
          if (reqId !== seqRef.current) return;
          setHasGasEth(ethBal > 0n);
        } catch {
          setHasGasEth(true);
        }

        if (!localProbe.deployed) {
          setPlayer(EMPTY_PLAYER);
          setWalletError("");
          return;
        }

        const contract = getReadContract(localProbe.rpc);
        const rawPlayer = await contract.getPlayer(nextAccount);
        if (reqId !== seqRef.current) return;

        setPlayer(normalizePlayer(rawPlayer));
        setWalletError("");
      } catch (err) {
        if (reqId !== seqRef.current) return;
        if (!silent) {
          setWalletError(parseContractError(err));
        }
      } finally {
        if (reqId === seqRef.current) {
          setIsLoadingPlayer(false);
        }
      }
    },
    [probeLocalReadProvider]
  );

  const connect = useCallback(async () => {
    const ethereum = window.ethereum;
    if (!ethereum) {
      setHasMetaMask(false);
      setWalletError("Không tìm thấy ví MetaMask. Vui lòng cài tiện ích MetaMask trên trình duyệt.");
      return;
    }

    setIsConnecting(true);
    setWalletError("");
    try {
      const accounts = await ethereum.request({ method: "eth_requestAccounts" });
      const selected = accounts && accounts.length > 0 ? accounts[0] : null;
      await syncWalletState(selected, false);
    } catch (err) {
      setWalletError(parseContractError(err));
    } finally {
      setIsConnecting(false);
    }
  }, [syncWalletState]);

  const switchToLocalNetwork = useCallback(async () => {
    const ethereum = window.ethereum;
    if (!ethereum) return;

    setWalletError("");
    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: EXPECTED_CHAIN_HEX }]
      });
      await syncWalletState(null, false);
    } catch (switchErr) {
      if (switchErr?.code === 4902) {
        try {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: EXPECTED_CHAIN_HEX,
                chainName: EXPECTED_NETWORK_NAME,
                rpcUrls: [EXPECTED_RPC_URL],
                nativeCurrency: {
                  name: "Hardhat ETH",
                  symbol: "ETH",
                  decimals: 18
                }
              }
            ]
          });
          await syncWalletState(null, false);
        } catch (addErr) {
          setWalletError(parseContractError(addErr));
        }
      } else {
        setWalletError(parseContractError(switchErr));
      }
    }
  }, [syncWalletState]);

  const getSigner = useCallback(async () => {
    if (!window.ethereum) {
      throw new Error("Không tìm thấy MetaMask.");
    }
    const freshProvider = new BrowserProvider(window.ethereum);
    return freshProvider.getSigner();
  }, []);

  const refreshPlayer = useCallback(async () => {
    if (!readProvider || !account || !isCorrectNetwork || !contractDeployed) return;
    try {
      const [raw, ethBal] = await Promise.all([
        getReadContract(readProvider).getPlayer(account),
        readProvider.getBalance(account)
      ]);
      setPlayer(normalizePlayer(raw));
      setHasGasEth(ethBal > 0n);
    } catch (err) {
      setWalletError(parseContractError(err));
    }
  }, [readProvider, account, isCorrectNetwork, contractDeployed]);

  useEffect(() => {
    syncWalletState(null, true);

    const ethereum = window.ethereum;
    if (!ethereum || typeof ethereum.on !== "function") return undefined;

    const handleAccountsChanged = (accounts) => {
      const next = accounts && accounts.length > 0 ? accounts[0] : null;
      setPlayer(EMPTY_PLAYER);
      setWalletError("");
      syncWalletState(next, true);
    };

    const handleChainChanged = () => {
      setPlayer(EMPTY_PLAYER);
      setWalletError("");
      syncWalletState(null, true);
    };

    ethereum.on("accountsChanged", handleAccountsChanged);
    ethereum.on("chainChanged", handleChainChanged);

    return () => {
      if (typeof ethereum.removeListener === "function") {
        ethereum.removeListener("accountsChanged", handleAccountsChanged);
        ethereum.removeListener("chainChanged", handleChainChanged);
      }
    };
  }, [syncWalletState]);

  return {
    hasMetaMask,
    provider: readProvider,
    account,
    chainId,
    isCorrectNetwork,
    contractDeployed,
    localNodeOnline,
    hasGasEth,
    player,
    isConnecting,
    isLoadingPlayer,
    walletError,
    connect,
    switchToLocalNetwork,
    refreshPlayer,
    syncWalletState,
    getSigner
  };
}
