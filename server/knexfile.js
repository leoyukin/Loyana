const shared = {
    migrations: { directory: './src/db/migrations' },
    seeds: { directory: './src/db/seeds' },
};

const sqliteBase = {
    client: 'better-sqlite3',
    useNullAsDefault: true,
    ...shared
}

const liveConfig = process.env.DATABASE_URL ? {
    client: 'pg',
    connection: process.env.DATABASE_URL,
    ...shared
} : {
    ...sqliteBase,
    connection: { filename: process.env.DB_FILE || './data/loyana.sqlite' }
}


export default {
    development: liveConfig,
    production: liveConfig,
    test: {
        ...sqliteBase,
        connection: { filename: ':memory:' }
    }
}