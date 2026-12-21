import { describe, expect, it } from "vitest";
import { Interface } from "ethers";
import deployment from "../../deployment/local.json";
import { CUSTOM_ERROR_MESSAGES, parseContractError } from "../errors.js";

describe("parseContractError", () => {
  const iface = new Interface(deployment.abi);

  it("translates MetaMask user rejection (T38)", () => {
    expect(parseContractError({ code: "ACTION_REJECTED" })).toContain("từ chối ký giao dịch");
    expect(parseContractError({ code: 4001 })).toContain("từ chối ký giao dịch");
  });

  it("translates network/RPC failures and empty BigNumberish chainId", () => {
    expect(parseContractError({ code: "NETWORK_ERROR" })).toContain("npm run node");
    expect(parseContractError({ message: "Failed to fetch" })).toContain("npm run node");
    expect(parseContractError({ message: "invalid BigNumberish string: empty string" })).toContain(
      "mở khóa MetaMask"
    );
  });

  it("decodes Solidity custom error revert data into Vietnamese messages", () => {
    const roomFullData = iface.encodeErrorResult("RoomFull");
    expect(parseContractError({ data: roomFullData })).toBe(CUSTOM_ERROR_MESSAGES.RoomFull);

    const invalidSecretData = iface.encodeErrorResult("InvalidSecret");
    expect(parseContractError({ info: { error: { data: invalidSecretData } } })).toBe(
      CUSTOM_ERROR_MESSAGES.InvalidSecret
    );

    const deadlinePassedData = iface.encodeErrorResult("DeadlinePassed");
    expect(parseContractError({ data: deadlinePassedData })).toBe(
      CUSTOM_ERROR_MESSAGES.DeadlinePassed
    );
  });
});
