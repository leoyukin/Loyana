
export async function up(knex) {
    await knex.schema.alterTable('rooms', (table) => {
        table.string('bg_url').nullable().defaultTo(null);
    })

    await knex.schema.alterTable('messages', (table) => {
        table.string('image_url').nullable().defaultTo(null);
    })
}

export async function down(knex) {
    await knex.schema.alterTable('messages', (table) => {
        table.dropColumn('image_url');
    })

    await knex.schema.alterTable('rooms', (table) => {
        table.dropColumn('bg_url');
    })

}