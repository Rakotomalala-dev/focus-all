import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import type { ImportSummary } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { ImportService } from "./import.service";

// RF-71 : le fichier exporté est renvoyé tel quel par le client.
@Controller("me/import")
export class ImportController {
  constructor(@Inject(ImportService) private readonly imports: ImportService) {}

  @Post()
  @HttpCode(200)
  import(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<ImportSummary> {
    return this.imports.import(auth, body);
  }
}
