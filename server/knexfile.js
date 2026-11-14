const base = {
    client: 'better-sqlite3',
    useNullAsDefault: true,
    migrations: { directory: './src/db/migrations' },
    seeds: { directory: './src/db/seeds' },
};
const fileDb = {
    filename: process.env.DB_FILE || './data/loyana.sqlite',
};
export default {
    development: { ...base, connection: fileDb },
    production: { ...base, connection: fileDb },
    test: { ...base, connection: { filename: ':memory:' } },
};