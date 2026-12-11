import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normalizeAmountInput } from "./format.ts";

describe("K. normalizeAmountInput (금액 입력 선행 0 제거)", () => {
  test("첫자리에 쌓인 0을 제거한다", () => {
    assert.equal(normalizeAmountInput("00010000"), "10000");
  });

  test("선행 0 하나만 있어도 제거한다", () => {
    assert.equal(normalizeAmountInput("0500"), "500");
  });

  test("이미 정상적인 값은 그대로 둔다", () => {
    assert.equal(normalizeAmountInput("10"), "10");
    assert.equal(normalizeAmountInput("100"), "100");
  });

  test("단독 0은 그대로 둔다 (아직 입력 중일 수 있음)", () => {
    assert.equal(normalizeAmountInput("0"), "0");
  });

  test("빈 문자열은 그대로 둔다", () => {
    assert.equal(normalizeAmountInput(""), "");
  });

  test("중간/끝의 0은 건드리지 않는다", () => {
    assert.equal(normalizeAmountInput("1000"), "1000");
    assert.equal(normalizeAmountInput("2000000"), "2000000");
  });

  test("소수점 이하 0은 그대로 둔다", () => {
    assert.equal(normalizeAmountInput("0.5"), "0.5");
  });
});
