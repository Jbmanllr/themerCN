import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { extractNoticeLicenseFiles, parsePackOutput } from "./check-pack.mjs"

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

describe("extractNoticeLicenseFiles", () => {
  it("extracts every deduplicated LICENSES/*.txt path referenced in packages/themer/NOTICE", () => {
    const noticePath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../NOTICE"
    )
    const notice = fs.readFileSync(noticePath, "utf8")
    const licenses = extractNoticeLicenseFiles(notice)

    expect(licenses).toEqual([
      "LICENSES/tweakcn-Apache-2.0.txt",
      "LICENSES/shadcn-ui-MIT.txt",
    ])
    for (const rel of licenses) {
      expect(fs.existsSync(path.resolve(path.dirname(noticePath), rel))).toBe(
        true
      )
    }
  })

  it("deduplicates repeated citations and returns empty when none exist", () => {
    expect(
      extractNoticeLicenseFiles(
        "See (LICENSES/a-MIT.txt) and LICENSES/b-Apache-2.0.txt and (LICENSES/a-MIT.txt)."
      )
    ).toEqual(["LICENSES/a-MIT.txt", "LICENSES/b-Apache-2.0.txt"])
    expect(extractNoticeLicenseFiles("No third-party licenses.")).toEqual([])
  })
})
