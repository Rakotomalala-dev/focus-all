import { authenticatedHttp } from "../auth/auth-instance";
import { useConnectionStore } from "../offline/connection-store";
import { replayOfflineOutbox } from "../offline/offline-service-instance";
import { offlineStore } from "../offline/offline-store-instance";
import { createCachedTaskRepository } from "./cached-task-repository";
import { createTaskRepository } from "./task-repository";

// Composition root : le repository distant est enveloppé du miroir local, donc
// toutes les lectures de l'application alimentent la copie hors ligne.
const httpRepository = createTaskRepository(authenticatedHttp);

export const remoteTaskRepository = httpRepository;
export const taskRepository = createCachedTaskRepository(httpRepository, offlineStore, undefined, {
  // Une création en ligne est confirmée immédiatement par un rejeu d'outbox ;
  // hors ligne, l'entrée reste en file pour la reconnexion.
  flushOutbox: async () => {
    // Déjà hors ligne : la création reste locale, sans attendre un timeout.
    if (!useConnectionStore.getState().isOnline) return;
    await replayOfflineOutbox();
  },
});
