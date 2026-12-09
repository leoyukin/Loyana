-- Dojo PostgreSQL 1 seed data (deterministic: ids are fixed so expected results are stable).
-- Run after schema.sql:  \i docs/dojo/postgres/01-queries/seed.sql

INSERT INTO users (id, username, role) VALUES
    (1, 'anakin', 'admin'),
    (2, 'shiro',  'trusted'),
    (3, 'kuro',   'member'),
    (4, 'mika',   'member'),
    (5, 'ren',    'member');

INSERT INTO rooms (id, name, owner_id, deleted_at) VALUES
    (1, 'lounge',      1, NULL),
    (2, 'movie night', 1, NULL),
    (3, 'study',       2, NULL),
    (4, 'old den',     3, '2026-12-05 12:00:00+00');   -- soft-deleted

INSERT INTO room_members (room_id, user_id, status) VALUES
    (1, 1, 'accepted'),
    (1, 2, 'accepted'),
    (2, 1, 'accepted'),
    (2, 3, 'pending'),
    (3, 2, 'accepted'),
    (3, 4, 'accepted'),
    (4, 3, 'accepted');

INSERT INTO messages (id, room_id, sender_id, content, deleted_at, created_at) VALUES
    (1, 1, 1, 'hey',            NULL, '2026-12-01 10:00:00+00'),
    (2, 1, 2, 'hi!',            NULL, '2026-12-01 10:01:00+00'),
    (3, 1, 1, 'movie tonight?', NULL, '2026-12-01 10:02:00+00'),
    (4, 1, 2, NULL,             '2026-12-01 10:10:00+00', '2026-12-01 10:03:00+00'),  -- deleted
    (5, 3, 2, 'chapter 4 done', NULL, '2026-12-02 09:00:00+00'),
    (6, 3, 4, 'nice',           NULL, '2026-12-02 09:05:00+00'),
    (7, 3, 4, 'lunch?',         NULL, '2026-12-02 09:10:00+00'),
    (8, 2, 1, 'picking a film', NULL, '2026-12-03 20:00:00+00');

-- Keep SERIAL counters in sync since we inserted explicit ids.
SELECT setval('users_id_seq',   (SELECT max(id) FROM users));
SELECT setval('rooms_id_seq',   (SELECT max(id) FROM rooms));
SELECT setval('messages_id_seq',(SELECT max(id) FROM messages));
SELECT setval('room_members_id_seq', (SELECT max(id) FROM room_members));
