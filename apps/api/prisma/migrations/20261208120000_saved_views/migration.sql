-- RF-14 : vues sauvegardées. Les filtres sont un document JSONB validé par
-- `savedViewFiltersSchema` (@focus/contracts) ; le nom est unique par espace de
-- travail pour que deux vues ne se confondent pas dans la liste.
CREATE TABLE "SavedView" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "filters" JSONB NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedView_workspaceId_name_key" ON "SavedView"("workspaceId", "name");

ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
