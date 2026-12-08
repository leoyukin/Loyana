import crypto from 'node:crypto';

export async function up(knex) {
    await knex.schema.alterTable('room_members', (table) => {
        table.string('stream_key').nullable().defaultTo(null);
    });
    const existing = await knex('room_members').whereNull('stream_key').select('id');
    for (const r of existing) {
        await knex('room_members').where({ id: r.id }).update({ stream_key: crypto.randomBytes(16).toString('hex') })
    }

}

export async function down(knex) {
    await knex.schema.alterTable('room_members', (table) => {
        table.dropColumn('stream_key');

    })

}