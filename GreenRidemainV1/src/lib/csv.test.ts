import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "./csv.ts";

test("csvCell leaves plain values alone and handles nullish", () => {
  assert.equal(csvCell("abc"), "abc");
  assert.equal(csvCell(12.5), "12.5");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
});

test("csvCell quotes commas, quotes and newlines (RFC 4180)", () => {
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("l1\nl2"), '"l1\nl2"');
  assert.equal(csvCell("l1\r\nl2"), '"l1\r\nl2"');
});

test("csvCell neutralises formula injection with a leading apostrophe", () => {
  for (const v of ["=SUM(A1)", "+1", "-1+2", "@cmd", "\t=1", "\r=1"]) {
    assert.ok(csvCell(v).replace(/^"/, "").startsWith("'"), v);
  }
  assert.equal(csvCell("=1,2"), `"'=1,2"`);
});

test("csvCell does not mangle real negative numbers", () => {
  assert.equal(csvCell(-5), "-5");
});

test("toCsv writes comment rows, header, rows, CRLF endings", () => {
  const out = toCsv(["month", "co2"], [["2025-01", 1.5], ["2025-02", "x,y"]], ["Methodology: modeled, not audited"]);
  assert.equal(
    out,
    '"# Methodology: modeled, not audited"\r\nmonth,co2\r\n2025-01,1.5\r\n2025-02,"x,y"\r\n',
  );
});
