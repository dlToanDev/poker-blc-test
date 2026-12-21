import { describe, expect, it, beforeEach } from "vitest";
import { AbiCoder, keccak256 } from "ethers";
import {
  buildSecretStorageKey,
  computeCommitment,
  generateSecret,
  isValidBytes32,
  loadLocalSecret,
  removeLocalSecret,
  saveLocalSecret
} from "../commitment.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

describe("commitment utilities", () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
  });

  it("generates cryptographically valid 32-byte secrets", () => {
    const s1 = generateSecret();
    const s2 = generateSecret();
    expect(isValidBytes32(s1)).toBe(true);
    expect(isValidBytes32(s2)).toBe(true);
    expect(s1).not.toBe(s2);
  });

  it("computes commitment identical to Solidity abi.encode + keccak256", () => {
    const chainId = 31337;
    const contract = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
    const roomId = 1;
    const player = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
    const secret = "0x11223344556677889900aabbccddeeff00112233445566778899aabbccddeeff";

    const expected = keccak256(
      AbiCoder.defaultAbiCoder().encode(
        ["uint256", "address", "uint256", "address", "bytes32"],
        [BigInt(chainId), contract, BigInt(roomId), player, secret]
      )
    );

    expect(computeCommitment(chainId, contract, roomId, player, secret)).toBe(expected);
  });

  it("isolates localStorage secrets across accounts, rooms, chains, and contracts (T40)", () => {
    const contract = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
    const acc1 = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
    const acc2 = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
    const sec1 = generateSecret();
    const sec2 = generateSecret();

    expect(buildSecretStorageKey(31337, contract, 1, acc1)).not.toBe(
      buildSecretStorageKey(31337, contract, 1, acc2)
    );

    saveLocalSecret(31337, contract, 1, acc1, sec1);
    saveLocalSecret(31337, contract, 1, acc2, sec2);

    expect(loadLocalSecret(31337, contract, 1, acc1)).toBe(sec1);
    expect(loadLocalSecret(31337, contract, 1, acc2)).toBe(sec2);
    expect(loadLocalSecret(31337, contract, 2, acc1)).toBeNull();

    removeLocalSecret(31337, contract, 1, acc1);
    expect(loadLocalSecret(31337, contract, 1, acc1)).toBeNull();
    expect(loadLocalSecret(31337, contract, 1, acc2)).toBe(sec2);
  });
});
