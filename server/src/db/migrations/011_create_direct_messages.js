export async function up(knex) {
    await knex.schema.createTable('direct_messages', (table) => {
        table.increments('id').primary();
        table.integer('sender_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
        table.integer('recipient_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
        table.text('content').nullable();
        table.string('sticker_url').nullable();
        table.string('image_url').nullable();
        table.timestamp('read_at').nullable().defaultTo(null);
        table.timestamp('deleted_at').nullable().defaultTo(null);
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.index(['sender_id', 'recipient_id', 'created_at']);
        table.index(['recipient_id', 'read_at']);
    })

}

export async function down(knex) {
    await knex.schema.dropTableIfExists('direct_messages');

}