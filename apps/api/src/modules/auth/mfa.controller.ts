import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import type { AuthTokens, MfaEnrollResponse, MfaStatus, MfaVerifyResponse } from "@focus/contracts";
import type { FastifyRequest } from "fastify";
import type { AuthContext } from "./auth-context";
import { AuthService } from "./auth.service";
import { CurrentAuth } from "./current-auth.decorator";
import { MfaService } from "./mfa.service";
import { Public } from "./public.decorator";
import { sessionMetaFrom } from "./session-meta";

// RF-70 : le second facteur vit sous `/auth` mais dans son propre contrôleur —
// l'`AuthController` reste consacré à l'identité et aux sessions.
@Controller("auth/mfa")
export class MfaController {
  constructor(
    @Inject(MfaService) private readonly mfa: MfaService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get()
  status(@CurrentAuth() auth: AuthContext): Promise<MfaStatus> {
    return this.mfa.status(auth.userId);
  }

  @Post("enroll")
  @HttpCode(201)
  enroll(@CurrentAuth() auth: AuthContext): Promise<MfaEnrollResponse> {
    return this.mfa.enroll(auth.userId);
  }

  @Post("verify")
  @HttpCode(200)
  verify(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<MfaVerifyResponse> {
    return this.mfa.verifyEnrollment(auth.userId, body);
  }

  @Delete()
  @HttpCode(204)
  disable(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<void> {
    return this.mfa.disable(auth.userId, body);
  }

  // Seconde étape de la connexion : le défi remplace les identifiants déjà
  // vérifiés, donc la route est publique mais sans effet sans jeton valide.
  @Public()
  @Post("login")
  @HttpCode(200)
  login(@Body() body: unknown, @Req() request: FastifyRequest): Promise<AuthTokens> {
    return this.auth.mfaLogin(body, sessionMetaFrom(request));
  }
}
