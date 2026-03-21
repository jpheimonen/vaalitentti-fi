/**
 * Drizzle ORM schema definitions for all database tables.
 *
 * Tables:
 * - candidates: mirrors candidate data from YAML content files
 * - tenttiSessions: tracks tentti session lifecycle
 * - chatMessages: stores individual messages within sessions
 */

import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ─── Candidates ────────────────────────────────────────────────────────────────

export const candidates = pgTable(
  'candidates',
  {
    /** Internal UUID primary key. */
    id: uuid('id').defaultRandom().primaryKey(),

    /** URL-friendly identifier (e.g. "sanna-marin"). Unique. */
    slug: text('slug').notNull().unique(),

    /** Candidate's first name. */
    firstName: text('first_name').notNull(),

    /** Candidate's last name. */
    lastName: text('last_name').notNull(),

    /** Slug of the candidate's party. */
    partySlug: text('party_slug').notNull(),

    /** Slug of the candidate's constituency (vaalipiiri). */
    constituencySlug: text('constituency_slug').notNull(),

    /** Whether the candidate is an incumbent member of parliament. */
    incumbent: boolean('incumbent').notNull().default(false),

    /** URL to the candidate's photo. */
    photoUrl: text('photo_url'),

    /** URL to the candidate's campaign website. */
    campaignWebsite: text('campaign_website'),

    /** Freeform description of the candidate's political history. */
    politicalHistory: text('political_history'),

    /** Parliamentary or municipal committee memberships (JSON array). */
    committeeMemberships: jsonb('committee_memberships').$type<string[]>(),

    /** Summary of the candidate's voting record. */
    votingRecord: text('voting_record'),

    /** Social media and web presence links (JSON object). */
    socialLinks: jsonb('social_links').$type<Record<string, string>>(),

    /** Vaalikone answers with question context (JSON array). */
    vaalikoneAnswers: jsonb('vaalikone_answers')
      .$type<
        Array<{
          questionText: string;
          answer: string | number;
          justification?: string;
        }>
      >()
      .notNull(),

    /** Record creation timestamp. */
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    /** Record last update timestamp. */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
);

// ─── Tentti Sessions ───────────────────────────────────────────────────────────

export const tenttiSessions = pgTable(
  'tentti_sessions',
  {
    /** Unique session identifier. */
    id: uuid('id').defaultRandom().primaryKey(),

    /** Reference to the candidate (foreign key to candidates.slug). */
    candidateSlug: text('candidate_slug')
      .notNull()
      .references(() => candidates.slug),

    /** Current state of the session. */
    state: text('state').notNull().default('active'),

    /** The language chosen for this session. */
    language: text('language').notNull().default('en'),

    /** Timestamp when the session was created. */
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    /** Timestamp of the last activity (message sent or received). */
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),

    /** Timestamp when the session was finalized, or null if still active. */
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),

    /** The reason the session was finalized, or null if still active. */
    finalizationReason: text('finalization_reason'),
  },
  (table) => ({
    candidateSlugIdx: uniqueIndex('tentti_sessions_candidate_slug_idx').on(table.candidateSlug),
    stateIdx: index('tentti_sessions_state_idx').on(table.state),
  }),
);

// ─── Chat Messages ─────────────────────────────────────────────────────────────

export const chatMessages = pgTable(
  'chat_messages',
  {
    /** Unique message identifier. */
    id: uuid('id').defaultRandom().primaryKey(),

    /** Reference to the tentti session (foreign key). */
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tenttiSessions.id),

    /** Who sent this message: 'ai' or 'candidate'. */
    role: text('role').notNull(),

    /** The message text content. */
    content: text('content').notNull(),

    /** Timestamp when the message was sent or generated. */
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionIdIdx: index('chat_messages_session_id_idx').on(table.sessionId),
  }),
);
