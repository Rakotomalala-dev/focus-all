import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { PrismaTagRepository } from "./prisma-tag.repository";
import { TAG_REPOSITORY } from "./tag.repository";
import { TagsController } from "./tags.controller";
import { TagsService } from "./tags.service";

@Module({
  imports: [WorkspacesModule],
  controllers: [TagsController],
  providers: [TagsService, { provide: TAG_REPOSITORY, useClass: PrismaTagRepository }],
  exports: [TAG_REPOSITORY, TagsService],
})
export class TagsModule {}
