import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
import type {
  Project,
  ProjectListResponse,
  ProjectMember,
  ProjectMemberListResponse,
  ProjectSection,
  ProjectSectionListResponse,
} from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { ProjectsService } from "./projects.service";

function publishVersion(reply: FastifyReply, project: Project): void {
  reply.header("etag", `"${project.version}"`);
}

// Controller = transport uniquement (N-1). RF-80 : un `VIEWER` reçoit 403
// sur toute écriture, la lecture reste permise.
@Controller("projects")
@UseGuards(WorkspaceWriteGuard)
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Post()
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Project> {
    const project = await this.projects.create(auth, body);
    reply.header("location", `/api/v1/projects/${project.id}`);
    publishVersion(reply, project);
    return project;
  }

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<ProjectListResponse> {
    return this.projects.list(auth);
  }

  @Get(":id")
  async findById(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Project> {
    const project = await this.projects.findById(auth, id);
    publishVersion(reply, project);
    return project;
  }

  // RF-80 : partage du projet. La liste répond aussi `canManage`, donc l'écran
  // sait s'il montre le formulaire d'invitation.
  @Get(":id/members")
  listMembers(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<ProjectMemberListResponse> {
    return this.projects.listMembers(auth, id);
  }

  @Post(":id/members")
  @HttpCode(201)
  addMember(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<ProjectMember> {
    return this.projects.addMember(auth, id, body);
  }

  @Patch(":id/members/:userId")
  @HttpCode(200)
  updateMemberRole(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() body: unknown,
  ): Promise<ProjectMember> {
    return this.projects.updateMemberRole(auth, id, userId, body);
  }

  @Delete(":id/members/:userId")
  @HttpCode(204)
  removeMember(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ): Promise<void> {
    return this.projects.removeMember(auth, id, userId);
  }

  // RF-13 : sous-ressource des sections, toujours scopée par projet.
  @Get(":id/sections")
  listSections(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<ProjectSectionListResponse> {
    return this.projects.listSections(auth, id);
  }

  @Post(":id/sections")
  async createSection(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ProjectSection> {
    const section = await this.projects.createSection(auth, id, body);
    reply.header("location", `/api/v1/projects/${section.projectId}/sections/${section.id}`);
    return section;
  }

  @Patch(":id/sections/:sectionId")
  @HttpCode(200)
  updateSection(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("sectionId") sectionId: string,
    @Body() body: unknown,
  ): Promise<ProjectSection> {
    return this.projects.updateSection(auth, id, sectionId, body);
  }

  @Delete(":id/sections/:sectionId")
  @HttpCode(204)
  async removeSection(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("sectionId") sectionId: string,
  ): Promise<void> {
    await this.projects.removeSection(auth, id, sectionId);
  }

  // Déclaré avant `:id` pour que `order` ne soit pas interprété comme un UUID.
  @Patch("order")
  @HttpCode(200)
  reorder(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<readonly Project[]> {
    return this.projects.reorder(auth, body);
  }

  @Patch(":id")
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
    @Headers("if-match") ifMatch: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Project> {
    const project = await this.projects.update(auth, id, body, ifMatch);
    publishVersion(reply, project);
    return project;
  }

  @Post(":id/restore")
  @HttpCode(200)
  restore(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<Project> {
    return this.projects.restore(auth, id);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Query() query: unknown,
    @Headers("if-match") ifMatch: string | undefined,
  ): Promise<void> {
    await this.projects.remove(auth, id, query, ifMatch);
  }
}
