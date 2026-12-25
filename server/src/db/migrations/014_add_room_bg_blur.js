export async function up(knex) {
    await knex.schema.alterTable('rooms', (table) => {
        table.integer('bg_blur').notNullable().defaultTo(10);
    });
    await knex('profiles')
        .where({ bio: 'Loyana lounge member...' })
        .update({ bio: 'Loyana member' });
}

export async function down(knex) {
    await knex.schema.alterTable('rooms', (table) => {
        table.dropColumn('bg_blur');
    });
}
