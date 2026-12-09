# PostgreSQL Setup (do this once)

You've used SQLite through Knex. PostgreSQL is the same SQL idea, but it runs as a **server** you connect to, with stricter types and more features. Loyana uses SQLite today, so this is a learning install and has no effect on the app.

## 1. Install
**Option A: native (recommended for learning `psql`)**
```powershell
winget install PostgreSQL.PostgreSQL.16
```
The installer asks for a password for the `postgres` superuser. Remember it. Keep the default port **5432**.

Then add the tools to your PATH (new terminal afterwards):
`C:\Program Files\PostgreSQL\16\bin`

**Option B: Docker** (if you install Docker later)
```bash
docker run --name dojo-pg -e POSTGRES_PASSWORD=dojo -p 5432:5432 -d postgres:16
```

## 2. Connect with `psql`
```powershell
psql -U postgres -h localhost
```

Create a database for the Dojo and connect to it:
```sql
CREATE DATABASE dojo;
\c dojo
```

## 3. `psql` commands to know (they start with `\`, no semicolon)
| Command | Meaning |
|---|---|
| `\l` | list databases |
| `\c name` | connect to a database |
| `\dt` | list tables |
| `\d tablename` | describe a table (columns, keys, constraints) |
| `\x` | toggle expanded (vertical) output |
| `\i path/to/file.sql` | run a SQL file |
| `\q` | quit |

SQL statements end with `;`. If the prompt shows `dojo-#` instead of `dojo=#`, you forgot the semicolon.

## 4. Load the practice data
From the repo root, inside `psql` (connected to `dojo`):
```sql
\i docs/dojo/postgres/01-queries/schema.sql
\i docs/dojo/postgres/01-queries/seed.sql
SELECT count(*) FROM users;   -- expect 5
```
If those two lines work, you're ready for the drills in `01-queries/exercises.md`.

## 5. Differences from SQLite worth noticing right away
- `SERIAL` (or `GENERATED ... AS IDENTITY`) makes auto-increment ids; SQLite uses `INTEGER PRIMARY KEY`.
- Real types: `TIMESTAMPTZ`, `BOOLEAN`, `TEXT`, `JSONB`. SQLite is loosely typed, Postgres enforces types.
- Strings use **single quotes** `'like this'`. Double quotes are for identifiers.
- Foreign keys are always enforced.

## Troubleshooting
- `psql` not recognized → PATH not set, or open a new terminal.
- `password authentication failed` → the password you set during install.
- `connection refused` → the PostgreSQL service isn't running (Services app → *postgresql-x64-16* → Start).
