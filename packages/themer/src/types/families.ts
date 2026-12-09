// Re-export facade over the single types-layer Slot-Capability Registry
// (`./slot-registry`) so internal imports keep working with zero duplicate
// metadata (ADR 0003 `types` layer).

export * from "./slot-registry"
