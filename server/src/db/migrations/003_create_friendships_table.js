export async function up(knex) {
    await knex.schema.createTable('friendships', (table) => {
        table.increments('id').primary();
        table
            .integer('requester_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table
            .integer('recipient_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.string('status').notNullable().defaultTo('pending');
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.timestamp('updated_at').defaultTo(knex.fn.now());

        table.unique(['requester_id', 'recipient_id']);
    });

}

export async function down(knex) {
    await knex.schema.dropTableIfExists('friendships');
}
