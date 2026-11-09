export default {
    development: {
        client: 'better-sqlite3',
        connection: {
            filename: process.env.DB_FILE || './data/loyana.sqlite',
        },
        useNullAsDefault: true,
        migrations: {
            directory: './src/db/migrations',
        },
        seeds: {
            directory: './src/db/seeds',
        },
    },
    test: {
        client: 'better-sqlite3',
        connection: {
            filename: ':memory:',
        },
        useNullAsDefault: true,
        migrations: {
            directory: './src/db/migrations',
        },
        seeds: {
            directory: './src/db/seeds',
        },
    },
};