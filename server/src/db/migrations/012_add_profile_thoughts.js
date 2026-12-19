export async function up(knex) {
    await knex.schema.alterTable('profiles', (table) => {
        table.string('thought_text', 60).nullable();
        table.timestamp('thought_updated_at').nullable();
    });

}

export async function down(knex) {
    await knex.schema.alterTable('profiles', (table) => {
        table.dropColumn('thought_updated_at');
        table.dropColumn('thought_text');
    })

}