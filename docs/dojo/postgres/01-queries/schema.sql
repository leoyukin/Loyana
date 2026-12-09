-- Dojo PostgreSQL 1: a small copy of Loyana's data model.
-- Run inside psql:  \i docs/dojo/postgres/01-queries/schema.sql

DROP TABLE IF EXISTS messages, room_members, rooms, users CASCADE;

CREATE TABLE users (
    id         SERIAL PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    role       TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'trusted', 'member')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE rooms (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    owner_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deleted_at TIMESTAMPTZ,                       -- NULL = active, set = soft-deleted
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE room_members (
    id      SERIAL PRIMARY KEY,
    room_id INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status  TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
    UNIQUE (room_id, user_id)
);

CREATE TABLE messages (
    id         SERIAL PRIMARY KEY,
    room_id    INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    sender_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content    TEXT,                               -- NULL when soft-deleted
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
