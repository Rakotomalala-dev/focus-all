import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AppConfigModule, APP_ENV } from "../../config/app-config.module";
import { AttachmentsModule } from "../attachments/attachments.module";
import type { Env } from "../../config/env.schema";
import {
  ACCOUNT_PURGE_STORE,
  AccountPurgeService,
  AccountPurgeWorker,
  PrismaAccountPurgeStore,
} from "./account-purge.service";
import { AuthController, MeController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { GOOGLE_OAUTH_CLIENT, HttpGoogleOAuthClient } from "./google-oauth.client";
import { MAILER, SmtpMailer } from "./mailer";
import { MfaCrypto } from "./mfa-crypto";
import { MfaController } from "./mfa.controller";
import { MFA_REPOSITORY } from "./mfa.repository";
import { MfaService } from "./mfa.service";
import { PasswordHasher } from "./password-hasher";
import { PrismaMfaRepository } from "./prisma-mfa.repository";

// JwtModule est exporté pour que le guard global (déclaré dans AppModule) et
// les tests d'intégration partagent exactement la même configuration de
// vérification : secret, issuer, audience et algorithme.
@Module({
  imports: [
    // La purge des comptes supprime les fichiers de pièces jointes avant la
    // cascade de la base (RF-06/RF-21).
    AttachmentsModule,
    // Nécessaire pour que `AuthService` et `PasswordHasher` injectent APP_ENV :
    // les imports internes de `JwtModule.registerAsync` ne sont pas exportés.
    AppConfigModule,
    JwtModule.registerAsync({
      imports: [AppConfigModule],
      inject: [APP_ENV],
      useFactory: (env: Env) => ({
        secret: env.JWT_ACCESS_SECRET,
        signOptions: {
          issuer: env.JWT_ISSUER,
          audience: env.JWT_AUDIENCE,
          expiresIn: env.JWT_ACCESS_TTL,
        },
        verifyOptions: {
          issuer: env.JWT_ISSUER,
          audience: env.JWT_AUDIENCE,
          algorithms: ["HS256"],
        },
      }),
    }),
  ],
  controllers: [AuthController, MeController, MfaController],
  providers: [
    AuthService,
    MfaService,
    { provide: MFA_REPOSITORY, useClass: PrismaMfaRepository },
    // La clé de chiffrement dérive du secret JWT : aucune variable nouvelle.
    {
      provide: MfaCrypto,
      useFactory: (env: Env) => new MfaCrypto(env.JWT_ACCESS_SECRET),
      inject: [APP_ENV],
    },
    AccountPurgeService,
    AccountPurgeWorker,
    { provide: ACCOUNT_PURGE_STORE, useClass: PrismaAccountPurgeStore },
    HttpGoogleOAuthClient,
    { provide: GOOGLE_OAUTH_CLIENT, useExisting: HttpGoogleOAuthClient },
    PasswordHasher,
    // Port de livraison remplaçable en test par une boîte mémoire.
    { provide: MAILER, useClass: SmtpMailer },
  ],
  exports: [JwtModule, AuthService, MAILER],
})
export class AuthModule {}
