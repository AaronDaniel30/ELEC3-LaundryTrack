import {
    hashPassword,
    validatePassword
} from './password.js';

export const SAMPLE_ROLES = [
    'owner',
    'staff',
    'customer'
];

const firstNames = [
    'Andrea', 'Miguel', 'Sofia', 'Gabriel',
    'Isabella', 'Daniel', 'Camille', 'Nathan',
    'Angela', 'Joshua', 'Bianca', 'Luis',
    'Nicole', 'Marco', 'Patricia', 'Paolo',
    'Jasmine', 'Carlo', 'Alyssa', 'Rafael'
];

const lastNames = [
    'Santos', 'Reyes', 'Cruz', 'Garcia',
    'Mendoza', 'Ramos', 'Flores', 'Aquino',
    'Castillo', 'Rivera', 'Torres', 'Villanueva',
    'Bautista', 'Gonzales', 'Navarro', 'Perez',
    'Fernandez', 'Lim', 'Morales', 'Lopez'
];

export async function seedDemoUsers(db, password) {
    validatePassword(password);

    if (password.length < 12) {
        throw new Error(
            'Demo password must contain at least 12 characters.'
        );
    }

    let created = 0;
    let skipped = 0;

    for (const [roleIndex, role] of SAMPLE_ROLES.entries()) {
        for (let i = 1; i <= 20; i++) {
            const number = String(i).padStart(2, '0');

            const email =
                'demo.' + role + number + '@example.com';

            const existing = await db.get(
                'SELECT id, role FROM users WHERE email = ?',
                [email]
            );

            if (existing) {
                if (existing.role !== role) {
                    throw new Error('Sample account role conflict.');
                }

                skipped++;
                continue;
            }

            const fullName =
                firstNames[i - 1] + ' ' +
                lastNames[(i - 1 + roleIndex) % lastNames.length];

            const passwordHash = await hashPassword(password);

            const result = await db.run(
                'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
                [fullName, email, passwordHash, role]
            );

            if (Number(result.changes) === 1) {
                created++;
            } else {
                skipped++;
            }
        }
    }

    const counts = await db.all(
        'SELECT role, COUNT(*) AS total FROM users GROUP BY role ORDER BY role'
    );

    return {
        created,
        skipped,
        counts
    };
}
