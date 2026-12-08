export async function up(knex) {
    await knex.schema.alterTable('invite_codes', (table) => {
        table.integer('max_uses').nullable().defaultTo(1);
        table.integer('use_count').notNullable().defaultTo(0);
        table.boolean('never_expires').notNullable().defaultTo(false);
        table.boolean('is_revoked').notNullable().defaultTo(false);
    });

    await knex.schema.alterTable('rooms', (table) => {
        table.timestamp('deleted_at').nullable().defaultTo(null);
    });


}

export async function down(knex) {
    await knex.schema.alterTable('rooms', (table) => {
        table.dropColumn('deleted_at');
    });

    await knex.schema.alterTable('invite_codes', (table) => {
        table.dropColumn('is_revoked');
        table.dropColumn('never_expires');
        table.dropColumn('use_count');
        table.dropColumn('max_uses');
    });

}