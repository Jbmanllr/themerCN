import { describe, expect, it } from "vitest"

import { parsePackOutput } from "./check-pack.mjs"

const samplePack = {
  filename: "themercn-0.0.0.tgz",
  files: [{ path: "package.json" }, { path: "dist/index.js" }],
}

describe("parsePackOutput", () => {
  it("parses npm <=11 array output", () => {
    const stdout = JSON.stringify([samplePack])

    expect(parsePackOutput(stdout, "themercn")).toEqual(samplePack)
  })

  it("parses npm 12 package-name-keyed object output", () => {
    const stdout = JSON.stringify({ themercn: samplePack })

    expect(parsePackOutput(stdout, "themercn")).toEqual(samplePack)
  })

  it("falls back to the first object entry when keyed under another name", () => {
    const stdout = JSON.stringify({ "@scope/themercn": samplePack })

    expect(parsePackOutput(stdout, "themercn")).toEqual(samplePack)
  })

  it.each([
    ["empty array", "[]"],
    ["empty object", "{}"],
    ["null", "null"],
    ["primitive", '"themercn"'],
    ["missing files array", JSON.stringify([{ filename: "themercn.tgz" }])],
    [
      "missing files array in object",
      JSON.stringify({ themercn: { filename: "themercn.tgz" } }),
    ],
    ["malformed JSON", "{not-json"],
  ])("throws a clear error on %s", (_label, stdout) => {
    expect(() => parsePackOutput(stdout, "themercn")).toThrow(/check-pack:/)
  })
})
