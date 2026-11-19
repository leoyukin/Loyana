export async function up(knex) {
    await knex.schema.alterTable('messages', (table) => {
        table.timestamp('deleted_at').nullable();
    });

}

export async function down(knex) {
    await knex.schema.alterTable('messages', (table) => {
        table.dropColumn('deleted_at');
    });
}