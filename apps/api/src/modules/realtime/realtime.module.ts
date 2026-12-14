import { Global, Module } from "@nestjs/common";
import { AppConfigModule } from "../../config/app-config.module";
import { AuthModule } from "../auth/auth.module";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { RealtimeGateway } from "./realtime.gateway";
import { RealtimeService } from "./realtime.service";

// Global : les services métier publient un événement sans dépendre d'un
// module de transport. `AuthModule` fournit JwtService, `WorkspacesModule` le
// repository utilisé pour vérifier l'adhésion à la connexion.
@Global()
@Module({
  imports: [AppConfigModule, AuthModule, WorkspacesModule],
  providers: [RealtimeService, RealtimeGateway],
  exports: [RealtimeService],
})
export class RealtimeModule {}
