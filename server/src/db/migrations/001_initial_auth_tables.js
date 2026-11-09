export async function up(knex) {
    await knex.schema.createTable('users', (table) => {
        table.increments('id').primary();
        table.string('email').notNullable().unique();
        table.string('username').notNullable().unique();
        table.string('password_hash').notNullable();
        table.string('role').notNullable().defaultTo('member');
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
    await knex.schema.createTable('invite_codes', (table) => {
        table.increments('id').primary();
        table.string('code').notNullable().unique();
        table.string('target_role').notNullable().defaultTo('member');
        table
            .integer('created_by')
            .unsigned()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table
            .integer('used_by')
            .unsigned()
            .nullable()
            .references('id')
            .inTable('users')
            .onDelete('SET NULL');
        table.timestamp('expires_at').notNullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
    await knex.schema.createTable('login_attempts', (table) => {
        table.increments('id').primary();
        table.string('email_attempted').notNullable();
        table.string('ip').notNullable();
        table.boolean('success').notNullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
}
export async function down(knex) {
    await knex.schema.dropTableIfExists('login_attempts');
    await knex.schema.dropTableIfExists('invite_codes');
    await knex.schema.dropTableIfExists('users');
}