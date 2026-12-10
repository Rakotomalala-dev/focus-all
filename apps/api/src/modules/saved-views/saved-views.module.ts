import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { PrismaSavedViewRepository } from "./prisma-saved-view.repository";
import { SAVED_VIEW_REPOSITORY } from "./saved-view.repository";
import { SavedViewsController } from "./saved-views.controller";
import { SavedViewsService } from "./saved-views.service";

@Module({
  imports: [WorkspacesModule],
  controllers: [SavedViewsController],
  providers: [
    SavedViewsService,
    { provide: SAVED_VIEW_REPOSITORY, useClass: PrismaSavedViewRepository },
  ],
})
export class SavedViewsModule {}
