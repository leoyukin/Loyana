import bcrypt from 'bcrypt';

export async function seed(knex) {
    await knex('profiles').del();
    await knex('invite_codes').del();
    await knex('users').del();

    const rawPassword = process.env.ADMIN_PASSWORD || 'changeme123';
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const [{ id: adminId }] = await knex('users').insert({
        email: process.env.ADMIN_EMAIL || 'admin@loyana.local',
        username: process.env.ADMIN_USERNAME || 'anakin',
        password_hash: passwordHash,
        role: 'admin',
    }).returning('id');

    await knex('profiles').insert({
        user_id: adminId,
        display_name: process.env.ADMIN_USERNAME || 'anakin',
        bio: 'Building Loyana zzZ',
    });

    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await knex('invite_codes').insert([
        {
            code: 'LOYANA-TRUSTED-01',
            target_role: 'trusted',
            created_by: adminId,
            expires_at: sevenDaysFromNow,
        },
        {
            code: 'LOYANA-FRIEND-01',
            target_role: 'member',
            created_by: adminId,
            expires_at: sevenDaysFromNow,
        },
    ]);
}