export async function up(knex) {
    await knex.schema.createTable('tickets', (table) => {
        table.increments('id').primary()
        table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
        table.string('subject', 100).notNullable();
        table.text('description').notNullable();
        table.string('status').notNullable().defaultTo('open');
        table.timestamp('created_at').defaultTo(knex.fn.now());
    })

}

export async function down(knex) {
    await knex.schema.dropTableIfExists('tickets');
}