-- RF-13 : sous-groupes nommés à l'intérieur d'un projet.
-- Migration additive uniquement (expand) : aucune colonne existante n'est
-- supprimée ni retypée, donc le code précédent reste déployable (N-11).

CREATE TABLE "ProjectSection" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "sortOrder" DECIMAL(30,15) NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProjectSection_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Task" ADD COLUMN "sectionId" UUID;

CREATE INDEX "ProjectSection_workspaceId_projectId_sortOrder_idx"
    ON "ProjectSection"("workspaceId", "projectId", "sortOrder");

CREATE INDEX "Task_workspaceId_projectId_sectionId_sortOrder_idx"
    ON "Task"("workspaceId", "projectId", "sectionId", "sortOrder");

ALTER TABLE "ProjectSection"
    ADD CONSTRAINT "ProjectSection_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectSection"
    ADD CONSTRAINT "ProjectSection_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Task"
    ADD CONSTRAINT "Task_sectionId_fkey"
    FOREIGN KEY ("sectionId") REFERENCES "ProjectSection"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
