import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AppConfigModule } from "./config/app-config.module";
import { ProblemDetailsFilter } from "./common/problem-details.filter";
import { DatabaseModule } from "./database/database.module";
import { ExportsModule } from "./modules/exports/exports.module";
import { FocusSessionsModule } from "./modules/focus-sessions/focus-sessions.module";
import { HabitsModule } from "./modules/habits/habits.module";
import { TimeTrackingModule } from "./modules/time-tracking/time-tracking.module";
import { TelemetryModule } from "./modules/telemetry/telemetry.module";
import { AuthGuard } from "./modules/auth/auth.guard";
import { AttachmentsModule } from "./modules/attachments/attachments.module";
import { CommentsModule } from "./modules/comments/comments.module";
import { AuthModule } from "./modules/auth/auth.module";
import { HealthModule } from "./modules/health/health.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { ProjectsModule } from "./modules/projects/projects.module";
import { RealtimeModule } from "./modules/realtime/realtime.module";
import { RemindersModule } from "./modules/reminders/reminders.module";
import { SavedViewsModule } from "./modules/saved-views/saved-views.module";
import { StatsModule } from "./modules/stats/stats.module";
import { SyncModule } from "./modules/sync/sync.module";
import { TagsModule } from "./modules/tags/tags.module";
import { TasksModule } from "./modules/tasks/tasks.module";
import { ViewsModule } from "./modules/views/views.module";
import { WorkspacesModule } from "./modules/workspaces/workspaces.module";

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    AttachmentsModule,
    AuthModule,
    CommentsModule,
    ExportsModule,
    FocusSessionsModule,
    HabitsModule,
    TimeTrackingModule,
    TelemetryModule,
    HealthModule,
    NotificationsModule,
    ProjectsModule,
    RealtimeModule,
    RemindersModule,
    SavedViewsModule,
    StatsModule,
    TagsModule,
    TasksModule,
    ViewsModule,
    WorkspacesModule,
    SyncModule,
  ],
  providers: [
    // Guard global : authentification par défaut de toute route, `@Public()`
    // pour les sondes. Le workspace vient du jeton, jamais du corps (N-3).
    { provide: APP_GUARD, useClass: AuthGuard },
    // Filtre global : toute exception sort en `application/problem+json` (N-8),
    // y compris depuis les modules ajoutés plus tard.
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule {}
