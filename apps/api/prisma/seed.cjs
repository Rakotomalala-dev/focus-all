// Jeu de données de développement — `pnpm --filter @focus/api db:seed`.
// Idempotent : les identifiants sont fixes, un second passage met à jour au lieu
// de dupliquer. Aucune donnée réelle, aucun secret : le mot de passe est celui
// documenté en doc 03 §2.4 pour le compte de démonstration local.
const { hash } = require("@node-rs/argon2");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const USER_ID = "0192a000-0000-7000-8000-000000000001";
const WORKSPACE_ID = "0192a000-0000-7000-8000-000000000002";
const PROJECT_ID = "0192a000-0000-7000-8000-000000000003";

const DEMO_EMAIL = process.env.SEED_EMAIL ?? "demo@focus.local";
const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "focus-dev-password";

// Deux comptes de dev, chacun dans SON propre espace personnel : la connexion
// place le jeton dans le workspace `isPersonal` de l'utilisateur, donc un compte
// qui n'en a pas se retrouve dans un espace partagé et voit les tâches des
// autres. Chaque compte a donc son workspace, son projet et ses trois tâches.
const MEMBERS = [
  {
    id: "0192a000-0000-7000-8000-000000000021",
    email: process.env.SEED_SARA_EMAIL ?? "sara@focus.local",
    displayName: "Sara",
    workspaceId: "0192a000-0000-7000-8000-000000000031",
    projectId: "0192a000-0000-7000-8000-000000000032",
    taskIds: [
      "0192a000-0000-7000-8000-000000000033",
      "0192a000-0000-7000-8000-000000000034",
      "0192a000-0000-7000-8000-000000000035",
    ],
  },
  {
    id: "0192a000-0000-7000-8000-000000000022",
    email: process.env.SEED_LEA_EMAIL ?? "lea@focus.local",
    displayName: "Léa",
    workspaceId: "0192a000-0000-7000-8000-000000000041",
    projectId: "0192a000-0000-7000-8000-000000000042",
    taskIds: [
      "0192a000-0000-7000-8000-000000000043",
      "0192a000-0000-7000-8000-000000000044",
      "0192a000-0000-7000-8000-000000000045",
    ],
  },
];

// Espace d'équipe pour exercer le partage d'un projet (RF-80) sans dépendre
// d'un e-mail : chaque compte de dev y adhère, le projet est partagé avec des
// rôles différents. Depuis l'écran Membres, un compte bascule vers cet espace.
const TEAM_WORKSPACE_ID = "0192a000-0000-7000-8000-000000000050";
const TEAM_PROJECT_ID = "0192a000-0000-7000-8000-000000000051";
const TEAM_PROJECT_MEMBERS = [
  { userId: USER_ID, role: "MANAGER" },
  { userId: "0192a000-0000-7000-8000-000000000021", role: "MANAGER" },
  { userId: "0192a000-0000-7000-8000-000000000022", role: "CONTRIBUTOR" },
];
const TEAM_TASKS = [
  {
    id: "0192a000-0000-7000-8000-000000000052",
    title: "Préparer la page d'accueil",
    sortOrder: "1.000000000000000",
    assigneeId: "0192a000-0000-7000-8000-000000000021",
  },
  {
    id: "0192a000-0000-7000-8000-000000000053",
    title: "Relire les textes",
    sortOrder: "2.000000000000000",
    assigneeId: "0192a000-0000-7000-8000-000000000022",
  },
];

const TASKS = [
  {
    id: "0192a000-0000-7000-8000-000000000011",
    title: "Découvrir la vue Aujourd'hui",
    sortOrder: "1.000000000000000",
  },
  {
    id: "0192a000-0000-7000-8000-000000000012",
    title: "Créer un projet",
    sortOrder: "2.000000000000000",
  },
  {
    id: "0192a000-0000-7000-8000-000000000013",
    title: "Planifier la semaine",
    sortOrder: "3.000000000000000",
  },
];

async function main() {
  const passwordHash = await hash(DEMO_PASSWORD, {
    // 2 = Argon2id (l'enum du paquet est un const enum interdit par
    // `isolatedModules`).
    algorithm: 2,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { id: USER_ID },
    update: { email: DEMO_EMAIL, displayName: "Démo Focus" },
    create: {
      id: USER_ID,
      email: DEMO_EMAIL,
      passwordHash,
      displayName: "Démo Focus",
    },
  });

  for (const member of MEMBERS) {
    await prisma.user.upsert({
      where: { id: member.id },
      // Le mot de passe est réappliqué : après un changement de
      // `SEED_PASSWORD`, le compte documenté reste utilisable.
      update: {
        email: member.email,
        displayName: member.displayName,
        passwordHash,
      },
      create: {
        id: member.id,
        email: member.email,
        passwordHash,
        displayName: member.displayName,
      },
    });
  }

  await prisma.workspace.upsert({
    where: { id: WORKSPACE_ID },
    update: {},
    create: {
      id: WORKSPACE_ID,
      name: "Espace de Démo",
      ownerId: USER_ID,
      isPersonal: true,
    },
  });

  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: WORKSPACE_ID, userId: USER_ID } },
    update: { role: "OWNER" },
    create: { workspaceId: WORKSPACE_ID, userId: USER_ID, role: "OWNER" },
  });

  // Retire un éventuel accès au workspace de démo : un membre partagé verrait
  // les tâches de démo, et la connexion pourrait le placer dans cet espace.
  await prisma.workspaceMember.deleteMany({
    where: { workspaceId: WORKSPACE_ID, userId: { in: MEMBERS.map((member) => member.id) } },
  });

  await prisma.project.upsert({
    where: { id: PROJECT_ID },
    update: {},
    create: {
      id: PROJECT_ID,
      workspaceId: WORKSPACE_ID,
      name: "Inbox",
      color: "blue",
    },
  });

  for (const task of TASKS) {
    await prisma.task.upsert({
      where: { id: task.id },
      update: {},
      create: {
        id: task.id,
        workspaceId: WORKSPACE_ID,
        projectId: PROJECT_ID,
        title: task.title,
        sortOrder: task.sortOrder,
        tagIds: [],
        createdBy: USER_ID,
      },
    });
  }

  // Espace personnel de chaque compte de dev : propriétaire unique, donc aucune
  // autre personne ne peut lire ni modifier ses tâches (le workspace du jeton
  // vient de la base, jamais du client).
  for (const member of MEMBERS) {
    await prisma.workspace.upsert({
      where: { id: member.workspaceId },
      update: { name: `Espace de ${member.displayName}`, ownerId: member.id, isPersonal: true },
      create: {
        id: member.workspaceId,
        name: `Espace de ${member.displayName}`,
        ownerId: member.id,
        isPersonal: true,
      },
    });

    await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: { workspaceId: member.workspaceId, userId: member.id },
      },
      update: { role: "OWNER" },
      create: { workspaceId: member.workspaceId, userId: member.id, role: "OWNER" },
    });

    await prisma.project.upsert({
      where: { id: member.projectId },
      update: {},
      create: {
        id: member.projectId,
        workspaceId: member.workspaceId,
        name: "Inbox",
        color: "blue",
      },
    });

    for (const [index, task] of TASKS.entries()) {
      const taskId = member.taskIds[index];
      if (taskId === undefined) {
        throw new Error(`Identifiant de tâche manquant pour ${member.email}`);
      }
      await prisma.task.upsert({
        where: { id: taskId },
        update: {},
        create: {
          id: taskId,
          workspaceId: member.workspaceId,
          projectId: member.projectId,
          title: task.title,
          sortOrder: task.sortOrder,
          tagIds: [],
          createdBy: member.id,
        },
      });
    }
  }

  // Espace d'équipe : le partage de projet se voit sans invitation par e-mail.
  await prisma.workspace.upsert({
    where: { id: TEAM_WORKSPACE_ID },
    update: { name: "Équipe Focus", ownerId: USER_ID, isPersonal: false },
    create: {
      id: TEAM_WORKSPACE_ID,
      name: "Équipe Focus",
      ownerId: USER_ID,
      isPersonal: false,
    },
  });

  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: TEAM_WORKSPACE_ID, userId: USER_ID } },
    update: { role: "OWNER" },
    create: { workspaceId: TEAM_WORKSPACE_ID, userId: USER_ID, role: "OWNER" },
  });

  for (const member of MEMBERS) {
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: TEAM_WORKSPACE_ID, userId: member.id } },
      update: { role: "MEMBER" },
      create: { workspaceId: TEAM_WORKSPACE_ID, userId: member.id, role: "MEMBER" },
    });
  }

  await prisma.project.upsert({
    where: { id: TEAM_PROJECT_ID },
    update: {},
    create: {
      id: TEAM_PROJECT_ID,
      workspaceId: TEAM_WORKSPACE_ID,
      name: "Site vitrine",
      color: "teal",
      description: "Projet partagé de démonstration.",
    },
  });

  for (const member of TEAM_PROJECT_MEMBERS) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: TEAM_PROJECT_ID, userId: member.userId } },
      update: { role: member.role },
      create: {
        projectId: TEAM_PROJECT_ID,
        userId: member.userId,
        role: member.role,
        addedById: USER_ID,
      },
    });
  }

  for (const task of TEAM_TASKS) {
    await prisma.task.upsert({
      where: { id: task.id },
      update: {},
      create: {
        id: task.id,
        workspaceId: TEAM_WORKSPACE_ID,
        projectId: TEAM_PROJECT_ID,
        title: task.title,
        sortOrder: task.sortOrder,
        tagIds: [],
        createdBy: USER_ID,
        assigneeId: task.assigneeId,
      },
    });
  }

  process.stdout.write(
    `Seed terminé : ${[DEMO_EMAIL, ...MEMBERS.map((member) => member.email)].join(", ")} — un espace personnel chacun, ${String(TASKS.length)} tâches par espace, plus l'espace d'équipe « Équipe Focus » et son projet partagé « Site vitrine ».\n`,
  );
}

main()
  .catch((error) => {
    process.stderr.write(
      `Seed échoué : ${error instanceof Error ? error.message : "erreur inconnue"}\n`,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
