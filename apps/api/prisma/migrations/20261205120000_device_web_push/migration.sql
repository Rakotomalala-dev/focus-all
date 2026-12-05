-- RF-51 : abonnement Web Push par appareil, sans toucher aux autres colonnes.
ALTER TABLE "Device"
  ADD COLUMN "webPushEndpoint" VARCHAR(2048),
  ADD COLUMN "webPushP256dh" VARCHAR(200),
  ADD COLUMN "webPushAuth" VARCHAR(100);

CREATE INDEX "Device_webPushEndpoint_idx" ON "Device"("webPushEndpoint");
