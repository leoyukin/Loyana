export async function up(knex) {
    await knex.schema.alterTable('rooms', (table) => {
        table.integer('streak_count').notNullable().defaultTo(0);
        table.string('streak_last_day', 10).nullable();
    });

    await knex.schema.createTable('message_reactions', (table) => {
        table.increments('id').primary();
        table.integer('message_id').unsigned().notNullable().references('id').inTable('messages').onDelete('CASCADE');
        table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('emoji', 16).notNullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.unique(['message_id', 'user_id', 'emoji']);
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('message_reactions');
    await knex.schema.alterTable('rooms', (table) => {
        table.dropColumn('streak_last_day');
        table.dropColumn('streak_count');
    })
}