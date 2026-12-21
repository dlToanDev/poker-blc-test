import { AbiCoder, keccak256 } from "ethers";

const STORAGE_PREFIX = "poker_mini_secret_v1";
const BYTES32_REGEX = /^0x[0-9a-fA-F]{64}$/;

/**
 * Sinh secret 32 byte ngẫu nhiên an toàn bằng Web Crypto API (không dùng Math.random).
 */
export function generateSecret() {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== "function") {
    throw new Error("Trình duyệt không hỗ trợ crypto.getRandomValues để tạo secret an toàn.");
  }
  const bytes = new Uint8Array(32);
  cryptoObj.getRandomValues(bytes);
  let hex = "0x";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export function isValidBytes32(value) {
  return typeof value === "string" && BYTES32_REGEX.test(value);
}

/**
 * Tính commitment hash khớp 100% với Poker.computeCommitment trong Solidity:
 * keccak256(abi.encode(chainId, contractAddress, roomId, playerAddress, secret))
 */
export function computeCommitment(chainId, contractAddress, roomId, playerAddress, secret) {
  if (!isValidBytes32(secret)) {
    throw new Error("Secret phải là chuỗi hex 32 byte hợp lệ (0x + 64 ký tự hex).");
  }
  const abiCoder = AbiCoder.defaultAbiCoder();
  const encoded = abiCoder.encode(
    ["uint256", "address", "uint256", "address", "bytes32"],
    [BigInt(chainId), contractAddress, BigInt(roomId), playerAddress, secret]
  );
  return keccak256(encoded);
}

export function buildSecretStorageKey(chainId, contractAddress, roomId, playerAddress) {
  return [
    STORAGE_PREFIX,
    String(chainId),
    String(contractAddress).toLowerCase(),
    String(roomId),
    String(playerAddress).toLowerCase()
  ].join(":");
}

export function saveLocalSecret(chainId, contractAddress, roomId, playerAddress, secret) {
  if (!isValidBytes32(secret)) {
    throw new Error("Không thể lưu secret không hợp lệ.");
  }
  const key = buildSecretStorageKey(chainId, contractAddress, roomId, playerAddress);
  try {
    globalThis.localStorage?.setItem(key, secret);
    return key;
  } catch {
    throw new Error("Không thể lưu secret vào localStorage trình duyệt.");
  }
}

export function loadLocalSecret(chainId, contractAddress, roomId, playerAddress) {
  const key = buildSecretStorageKey(chainId, contractAddress, roomId, playerAddress);
  try {
    const val = globalThis.localStorage?.getItem(key);
    return isValidBytes32(val) ? val : null;
  } catch {
    return null;
  }
}

export function removeLocalSecret(chainId, contractAddress, roomId, playerAddress) {
  const key = buildSecretStorageKey(chainId, contractAddress, roomId, playerAddress);
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}
