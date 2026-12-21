import { describe, expect, it } from "vitest";
import {
  decodeCard,
  formatCardLabel,
  formatCountdown,
  isSameAddress,
  shortenAddress
} from "../cardUtils.js";

describe("cardUtils", () => {
  it("decodes card IDs 0..51 accurately matching PokerHand.sol", () => {
    expect(decodeCard(0)).toMatchObject({ rank: 2, rankLabel: "2", suit: 0, suitSymbol: "♠", isRed: false });
    expect(decodeCard(12)).toMatchObject({ rank: 14, rankLabel: "A", suit: 0, suitSymbol: "♠", isRed: false });
    expect(decodeCard(13)).toMatchObject({ rank: 2, rankLabel: "2", suit: 1, suitSymbol: "♥", isRed: true });
    expect(decodeCard(26)).toMatchObject({ rank: 2, rankLabel: "2", suit: 2, suitSymbol: "♦", isRed: true });
    expect(decodeCard(51)).toMatchObject({ rank: 14, rankLabel: "A", suit: 3, suitSymbol: "♣", isRed: false });

    expect(formatCardLabel(0)).toBe("2♠");
    expect(formatCardLabel(12)).toBe("A♠");
    expect(formatCardLabel(25)).toBe("A♥");
  });

  it("rejects out-of-range card IDs", () => {
    expect(() => decodeCard(-1)).toThrow();
    expect(() => decodeCard(52)).toThrow();
  });

  it("formats addresses and countdowns safely", () => {
    expect(shortenAddress("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266")).toBe("0xf39F...2266");
    expect(formatCountdown(185)).toBe("03:05");
    expect(formatCountdown(-10)).toBe("00:00");
    expect(isSameAddress("0xAbCd", "0xabcd")).toBe(true);
    expect(isSameAddress("0xAbCd", "0x1234")).toBe(false);
  });
});
