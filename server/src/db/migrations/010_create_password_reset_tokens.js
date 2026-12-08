export async function up(knex) {
    await knex.schema.createTable('password_reset_tokens', (table) => {
        table.increments('id').primary();
        table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
        table.string('token_hash', 64).notNullable();
        table.integer('created_by').unsigned().nullable().references('users.id').onDelete('SET NULL');
        table.timestamp('expires_at').notNullable();
        table.timestamp('used_at').nullable().defaultTo(null);
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });

}

export async function down(knex) {
    await knex.schema.dropTableIfExists('password_reset_tokens');
}