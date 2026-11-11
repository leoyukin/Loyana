export async function up(knex) {
    await knex.schema.createTable('profiles', (table) => {
        table
            .integer('user_id')
            .unsigned()
            .primary()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.string('display_name').notNullable();
        table.string('bio', 280).notNullable().defaultTo('');
        table.string('avatar_url').nullable();
        table.string('banner_url').nullable();
        table.timestamp('updated_at').defaultTo(knex.fn.now());
    });
}
export async function down(knex) {
    await knex.schema.dropTableIfExists('profiles');
}