export async function up(knex) {
    // 1. Rooms table 
    await knex.schema.createTable('rooms', (table) => {
        table.increments('id').primary();
        table.string('name', 20).notNullable();
        table
            .integer('owner_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.string('avatar_url').nullable();
        table.string('banner_url').nullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
    // 2. Room members & pending invites
    await knex.schema.createTable('room_members', (table) => {
        table.increments('id').primary();
        table
            .integer('room_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('rooms')
            .onDelete('CASCADE');
        table
            .integer('user_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.string('status').notNullable().defaultTo('pending');
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.unique(['room_id', 'user_id']);
    });
    // 3. Custom user stickers
    await knex.schema.createTable('stickers', (table) => {
        table.increments('id').primary();
        table
            .integer('user_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.string('file_url').notNullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
    // 4. Persistent room chat messages
    await knex.schema.createTable('messages', (table) => {
        table.increments('id').primary();
        table
            .integer('room_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('rooms')
            .onDelete('CASCADE');
        table
            .integer('sender_id')
            .unsigned()
            .notNullable()
            .references('id')
            .inTable('users')
            .onDelete('CASCADE');
        table.text('content').nullable();
        table.string('sticker_url').nullable();
        table.timestamp('created_at').defaultTo(knex.fn.now());
    });
}
export async function down(knex) {

    await knex.schema.dropTableIfExists('messages');
    await knex.schema.dropTableIfExists('stickers');
    await knex.schema.dropTableIfExists('room_members');
    await knex.schema.dropTableIfExists('rooms');
}