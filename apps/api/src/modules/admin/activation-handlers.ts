import type { Container } from '../../container.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';

// Activation events (PP1.13-S01a; ADM-02; D-559): the first time a member publishes a project, has a
// connection accepted, posts, joins a project team or saves a listing is stored with its time, one
// row per member and action (later ones are ignored). Follows don't count. Whether it falls in the
// activation window is decided when the metric is computed (S02), so the window can change.

type Action =
  | 'project_published'
  | 'connection_accepted'
  | 'post_created'
  | 'team_joined'
  | 'opportunity_saved';

export function registerActivationHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  const { prisma } = container;
  const record = async (userIds: (string | undefined)[], action: Action, at: Date) => {
    const rows = userIds.filter((id): id is string => !!id);
    if (rows.length === 0) return;
    await prisma.userActivationEvent.createMany({
      data: rows.map((userId) => ({ userId, action, occurredAt: at })),
      skipDuplicates: true,
    });
  };

  registry.on('ProjectPublished', async (event) => {
    const project = await prisma.project.findUnique({
      where: { id: event.payload.projectId },
      select: { ownerId: true },
    });
    await record([project?.ownerId], 'project_published', new Date(event.occurredAt));
  });
  registry.on('ConnectionAccepted', (event) =>
    record(
      [event.payload.requesterId, event.payload.addresseeId],
      'connection_accepted',
      new Date(event.occurredAt),
    ),
  );
  registry.on('PostCreated', (event) =>
    record([event.payload.authorId], 'post_created', new Date(event.occurredAt)),
  );
  registry.on('ProjectJoinAccepted', (event) =>
    record([event.payload.userId], 'team_joined', new Date(event.occurredAt)),
  );
  registry.on('ProjectInvitationAnswered', (event) =>
    event.payload.accepted
      ? record([event.payload.inviteeId], 'team_joined', new Date(event.occurredAt))
      : Promise.resolve(),
  );
  registry.on('OpportunitySaved', (event) =>
    record([event.payload.userId], 'opportunity_saved', new Date(event.occurredAt)),
  );
}
