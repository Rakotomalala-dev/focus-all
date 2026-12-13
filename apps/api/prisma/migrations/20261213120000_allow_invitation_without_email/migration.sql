-- RF-80 : une invitation peut porter un code partageable au lieu d'une adresse
-- e-mail. Les invitations déjà en base gardent leur adresse.
ALTER TABLE "WorkspaceInvitation" ALTER COLUMN "email" DROP NOT NULL;
