import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import type { Attachment, AttachmentContent, AttachmentListResponse } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { AttachmentsService } from "./attachments.service";

// RF-21 : pièces jointes d'une tâche, transport JSON base64 (voir contrat).
@Controller()
export class AttachmentsController {
  constructor(@Inject(AttachmentsService) private readonly attachments: AttachmentsService) {}

  @Get("tasks/:id/attachments")
  list(
    @CurrentAuth() auth: AuthContext,
    @Param("id") taskId: string,
  ): Promise<AttachmentListResponse> {
    return this.attachments.list(auth, taskId);
  }

  @Post("tasks/:id/attachments")
  @HttpCode(201)
  upload(
    @CurrentAuth() auth: AuthContext,
    @Param("id") taskId: string,
    @Body() body: unknown,
  ): Promise<Attachment> {
    return this.attachments.upload(auth, taskId, body);
  }

  @Get("attachments/:id")
  download(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<AttachmentContent> {
    return this.attachments.download(auth, id);
  }

  @Delete("attachments/:id")
  @HttpCode(204)
  async remove(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<void> {
    await this.attachments.remove(auth, id);
  }
}
