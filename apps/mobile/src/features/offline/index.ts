// Surface publique de la feature hors ligne : les réglages consomment la
// section, la racine monte le bandeau et le bootstrap de synchronisation.
export {
  useOfflineCache,
  useOfflineConflicts,
  useOfflineSync,
  useResetOfflineData,
  useResolveConflict,
} from "./api/use-offline";
export { ConflictSection } from "./components/ConflictSection";
export { ConnectionBanner } from "./components/ConnectionBanner";
export { OfflineDataSection } from "./components/OfflineDataSection";
