-- RF-43 (habitudes) et RF-70 (préparation MFA).
-- Migration additive uniquement (expand) : aucune colonne existante n'est
-- supprimée, renommée ni retypée, donc le code précédent reste déployable
-- (N-11). Elle n'est pas appliquée automatiquement : `prisma migrate deploy`
-- attend la disponibilité de la base.

CREATE TYPE "HabitFrequency" AS ENUM ('DAILY', 'WEEKDAYS', 'WEEKLY_TARGET');

ALTER TABLE "User" ADD COLUMN "mfaSecret" VARCHAR(255);
ALTER TABLE "User" ADD COLUMN "mfaEnabledAt" TIMESTAMPTZ(3);
ALTER TABLE "User"
    ADD COLUMN "mfaRecoveryCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "Habit" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "icon" VARCHAR(64),
    "frequency" "HabitFrequency" NOT NULL DEFAULT 'DAILY',
    "targetCount" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Habit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HabitEntry" (
    "habitId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitEntry_pkey" PRIMARY KEY ("habitId", "date")
);

CREATE INDEX "Habit_userId_deletedAt_idx" ON "Habit"("userId", "deletedAt");

ALTER TABLE "Habit"
    ADD CONSTRAINT "Habit_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HabitEntry"
    ADD CONSTRAINT "HabitEntry_habitId_fkey"
    FOREIGN KEY ("habitId") REFERENCES "Habit"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
