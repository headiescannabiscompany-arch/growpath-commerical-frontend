import { uuid } from "expo-modules-core";

export function journalSaveKey() {
  return globalThis.crypto?.randomUUID?.() || uuid.v4();
}
