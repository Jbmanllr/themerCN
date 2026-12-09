// Zero-dependency JSON Schema Draft-07 validator tailored for verifying
// generated W3C DTCG 2025.10 documents (`themer.resolver.json` and `tokens.json`)
// directly against the pinned official schema fixture
// (`__fixtures__/dtcg-2025.10-resolver.schema.json`).

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

type JsonSchemaObject = {
  readonly $id?: string
  readonly $ref?: string
  readonly type?: string | readonly string[]
  readonly const?: unknown
  readonly enum?: readonly unknown[]
  readonly pattern?: string
  readonly format?: string
  readonly minimum?: number
  readonly maximum?: number
  readonly exclusiveMaximum?: number
  readonly required?: readonly string[]
  readonly minProperties?: number
  readonly properties?: Readonly<Record<string, JsonSchema>>
  readonly patternProperties?: Readonly<Record<string, JsonSchema>>
  readonly additionalProperties?: boolean | JsonSchema
  readonly items?: JsonSchema | readonly JsonSchema[]
  readonly additionalItems?: boolean | JsonSchema
  readonly minItems?: number
  readonly maxItems?: number
  readonly allOf?: readonly JsonSchema[]
  readonly anyOf?: readonly JsonSchema[]
  readonly oneOf?: readonly JsonSchema[]
  readonly not?: JsonSchema
  readonly if?: JsonSchema
  readonly then?: JsonSchema
  readonly else?: JsonSchema
  readonly definitions?: Readonly<Record<string, JsonSchema>>
  readonly $defs?: Readonly<Record<string, JsonSchema>>
  readonly [key: string]: unknown
}

type JsonSchema = boolean | JsonSchemaObject

const REGEX_CACHE = new Map<string, RegExp>()

function getRegExp(pattern: string): RegExp {
  let cached = REGEX_CACHE.get(pattern)
  if (!cached) {
    cached = new RegExp(pattern)
    REGEX_CACHE.set(pattern, cached)
  }
  return cached
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function jsonDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!jsonDeepEqual(a[i], b[i])) return false
    }
    return true
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a)
    const keysB = Object.keys(b)
    if (keysA.length !== keysB.length) return false
    for (const key of keysA) {
      if (!Object.hasOwn(b, key) || !jsonDeepEqual(a[key], b[key])) {
        return false
      }
    }
    return true
  }
  return false
}

function matchesJsonType(value: unknown, expected: string): boolean {
  switch (expected) {
    case "null":
      return value === null
    case "boolean":
      return typeof value === "boolean"
    case "string":
      return typeof value === "string"
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "integer":
      return typeof value === "number" && Number.isInteger(value)
    case "array":
      return Array.isArray(value)
    case "object":
      return isPlainObject(value)
    default:
      return false
  }
}

function resolveJsonPointer(
  doc: JsonSchemaObject,
  pointer: string
): JsonSchema {
  if (pointer === "" || pointer === "#") return doc
  const raw = pointer.startsWith("#/") ? pointer.slice(2) : pointer
  const segments = raw
    .split("/")
    .map((seg) => seg.replaceAll("~1", "/").replaceAll("~0", "~"))
  let cursor: unknown = doc
  for (const segment of segments) {
    if (!isPlainObject(cursor) || !Object.hasOwn(cursor, segment)) {
      throw new Error(
        `Unresolvable JSON Pointer "${pointer}" in schema "${doc.$id ?? "<root>"}"`
      )
    }
    cursor = cursor[segment]
  }
  if (typeof cursor === "boolean" || isPlainObject(cursor)) {
    return cursor as JsonSchema
  }
  throw new Error(`Pointer "${pointer}" did not resolve to a JSON Schema`)
}

function indexSchemaIds(
  node: unknown,
  registry: Map<string, JsonSchemaObject>
): void {
  if (!isPlainObject(node)) return
  if (typeof node.$id === "string") {
    registry.set(node.$id, node as JsonSchemaObject)
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "const" || key === "enum") continue
    if (Array.isArray(value)) {
      for (const item of value) indexSchemaIds(item, registry)
    } else if (isPlainObject(value)) {
      indexSchemaIds(value, registry)
    }
  }
}

const FIXTURE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "__fixtures__/dtcg-2025.10-resolver.schema.json"
)

const ROOT_SCHEMA = JSON.parse(
  fs.readFileSync(FIXTURE_PATH, "utf8")
) as JsonSchemaObject

const SCHEMA_BY_ID = new Map<string, JsonSchemaObject>()
indexSchemaIds(ROOT_SCHEMA, SCHEMA_BY_ID)

const JSON_POINTER_URI_FRAGMENT_RE = /^#(?:\/(?:[^~/]|~[01])*)*$/

function resolveRef(
  ref: string,
  activeDoc: JsonSchemaObject
): { readonly schema: JsonSchema; readonly doc: JsonSchemaObject } {
  const hashIdx = ref.indexOf("#")
  const baseUri = hashIdx >= 0 ? ref.slice(0, hashIdx) : ref
  const fragment = hashIdx >= 0 ? ref.slice(hashIdx) : ""
  const targetDoc = baseUri ? SCHEMA_BY_ID.get(baseUri) : activeDoc
  if (!targetDoc) {
    throw new Error(`Unknown external $ref "${ref}" in pinned DTCG schema`)
  }
  const resolved = fragment
    ? resolveJsonPointer(targetDoc, fragment)
    : targetDoc
  const nextDoc =
    isPlainObject(resolved) && typeof resolved.$id === "string"
      ? (resolved as JsonSchemaObject)
      : targetDoc
  return { schema: resolved, doc: nextDoc }
}

function validateNode(
  value: unknown,
  schema: JsonSchema,
  activeDoc: JsonSchemaObject,
  instancePath: string,
  errors: string[],
  maxErrors: number
): void {
  if (errors.length >= maxErrors) return
  if (typeof schema === "boolean") {
    if (!schema) {
      errors.push(`${instancePath || "/"}: rejected by false schema`)
    }
    return
  }

  const doc =
    typeof schema.$id === "string"
      ? (SCHEMA_BY_ID.get(schema.$id) ?? schema)
      : activeDoc

  if (typeof schema.$ref === "string") {
    const target = resolveRef(schema.$ref, doc)
    validateNode(
      value,
      target.schema,
      target.doc,
      instancePath,
      errors,
      maxErrors
    )
    return
  }

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!allowed.some((t) => matchesJsonType(value, t))) {
      errors.push(
        `${instancePath || "/"}: expected type ${allowed.join("|")}, got ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`
      )
      return
    }
  }

  if (Object.hasOwn(schema, "const") && !jsonDeepEqual(value, schema.const)) {
    errors.push(
      `${instancePath || "/"}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`
    )
  }

  if (
    schema.enum !== undefined &&
    !schema.enum.some((entry) => jsonDeepEqual(value, entry))
  ) {
    errors.push(
      `${instancePath || "/"}: value ${JSON.stringify(value)} not in enum [${schema.enum.map((e) => JSON.stringify(e)).join(", ")}]`
    )
  }

  if (typeof value === "string") {
    if (
      schema.pattern !== undefined &&
      !getRegExp(schema.pattern).test(value)
    ) {
      errors.push(
        `${instancePath || "/"}: "${value}" does not match pattern ${schema.pattern}`
      )
    }
    if (
      schema.format === "json-pointer-uri-fragment" &&
      !JSON_POINTER_URI_FRAGMENT_RE.test(value)
    ) {
      errors.push(
        `${instancePath || "/"}: "${value}" is not a valid json-pointer-uri-fragment`
      )
    }
    if (
      schema.format === "uri-reference" &&
      (value.length === 0 || /\s/.test(value))
    ) {
      errors.push(
        `${instancePath || "/"}: "${value}" is not a valid uri-reference`
      )
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(
        `${instancePath || "/"}: ${value} < minimum ${schema.minimum}`
      )
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(
        `${instancePath || "/"}: ${value} > maximum ${schema.maximum}`
      )
    }
    if (
      schema.exclusiveMaximum !== undefined &&
      value >= schema.exclusiveMaximum
    ) {
      errors.push(
        `${instancePath || "/"}: ${value} >= exclusiveMaximum ${schema.exclusiveMaximum}`
      )
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(
        `${instancePath || "/"}: array length ${value.length} < minItems ${schema.minItems}`
      )
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(
        `${instancePath || "/"}: array length ${value.length} > maxItems ${schema.maxItems}`
      )
    }
    const itemsSchema = schema.items
    if (Array.isArray(itemsSchema)) {
      const tuple: readonly JsonSchema[] = itemsSchema
      for (let i = 0; i < value.length; i += 1) {
        if (errors.length >= maxErrors) break
        if (i < tuple.length) {
          validateNode(
            value[i],
            tuple[i]!,
            doc,
            `${instancePath}/${i}`,
            errors,
            maxErrors
          )
        } else if (schema.additionalItems === false) {
          errors.push(
            `${instancePath}/${i}: additional tuple item is not allowed`
          )
        } else if (schema.additionalItems !== undefined) {
          validateNode(
            value[i],
            schema.additionalItems,
            doc,
            `${instancePath}/${i}`,
            errors,
            maxErrors
          )
        }
      }
    } else if (itemsSchema !== undefined) {
      const singleItemSchema = itemsSchema as JsonSchema
      for (let i = 0; i < value.length; i += 1) {
        if (errors.length >= maxErrors) break
        validateNode(
          value[i],
          singleItemSchema,
          doc,
          `${instancePath}/${i}`,
          errors,
          maxErrors
        )
      }
    }
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value)
    if (
      schema.minProperties !== undefined &&
      keys.length < schema.minProperties
    ) {
      errors.push(
        `${instancePath || "/"}: object has ${keys.length} properties < minProperties ${schema.minProperties}`
      )
    }
    if (schema.required !== undefined) {
      for (const reqKey of schema.required) {
        if (!Object.hasOwn(value, reqKey)) {
          errors.push(
            `${instancePath || "/"}: missing required property "${reqKey}"`
          )
        }
      }
    }
    const props = schema.properties
    const patProps = schema.patternProperties
      ? Object.entries(schema.patternProperties)
      : null
    for (const key of keys) {
      if (errors.length >= maxErrors) break
      const childPath = `${instancePath}/${key}`
      const childVal = value[key]
      let matched = false
      if (props && Object.hasOwn(props, key)) {
        matched = true
        validateNode(childVal, props[key]!, doc, childPath, errors, maxErrors)
      }
      if (patProps) {
        for (const [pattern, subSchema] of patProps) {
          if (getRegExp(pattern).test(key)) {
            matched = true
            validateNode(childVal, subSchema, doc, childPath, errors, maxErrors)
          }
        }
      }
      if (!matched && schema.additionalProperties !== undefined) {
        if (schema.additionalProperties === false) {
          errors.push(
            `${childPath}: additional property "${key}" is not allowed`
          )
        } else {
          validateNode(
            childVal,
            schema.additionalProperties,
            doc,
            childPath,
            errors,
            maxErrors
          )
        }
      }
    }
  }

  if (schema.allOf !== undefined) {
    for (const sub of schema.allOf) {
      validateNode(value, sub, doc, instancePath, errors, maxErrors)
    }
  }

  if (schema.anyOf !== undefined) {
    let anyPassed = false
    for (const sub of schema.anyOf) {
      const subErrors: string[] = []
      validateNode(value, sub, doc, instancePath, subErrors, 1)
      if (subErrors.length === 0) {
        anyPassed = true
        break
      }
    }
    if (!anyPassed) {
      errors.push(`${instancePath || "/"}: matched 0 schemas in anyOf`)
    }
  }

  if (schema.oneOf !== undefined) {
    let matchCount = 0
    const branchErrors: string[] = []
    for (const sub of schema.oneOf) {
      const subErrors: string[] = []
      validateNode(value, sub, doc, instancePath, subErrors, 1)
      if (subErrors.length === 0) {
        matchCount += 1
      } else if (subErrors[0]) {
        branchErrors.push(subErrors[0])
      }
    }
    if (matchCount !== 1) {
      errors.push(
        `${instancePath || "/"}: matched ${matchCount} schemas in oneOf (expected 1; sample: ${branchErrors[0] ?? "multiple matched"})`
      )
    }
  }

  if (schema.not !== undefined) {
    const subErrors: string[] = []
    validateNode(value, schema.not, doc, instancePath, subErrors, 1)
    if (subErrors.length === 0) {
      errors.push(`${instancePath || "/"}: must NOT match 'not' sub-schema`)
    }
  }

  if (schema.if !== undefined) {
    const ifErrors: string[] = []
    validateNode(value, schema.if, doc, instancePath, ifErrors, 1)
    if (ifErrors.length === 0) {
      if (schema.then !== undefined) {
        validateNode(value, schema.then, doc, instancePath, errors, maxErrors)
      }
    } else if (schema.else !== undefined) {
      validateNode(value, schema.else, doc, instancePath, errors, maxErrors)
    }
  }
}

/** Validate a W3C DTCG 2025.10 resolver document against the pinned official `resolver.json` schema. */
export function validateDtcgResolver(doc: unknown): readonly string[] {
  const errors: string[] = []
  validateNode(doc, ROOT_SCHEMA, ROOT_SCHEMA, "", errors, 20)
  return errors
}

/** Validate a W3C DTCG 2025.10 token document against the pinned official `format.json` sub-schema. */
export function validateDtcgTokens(doc: unknown): readonly string[] {
  const formatSchema = SCHEMA_BY_ID.get(
    "https://www.designtokens.org/schemas/2025.10/format.json"
  )
  if (!formatSchema) {
    throw new Error("Pinned DTCG schema is missing 2025.10/format.json")
  }
  const errors: string[] = []
  validateNode(doc, formatSchema, formatSchema, "", errors, 20)
  return errors
}
