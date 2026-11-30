export function createUserController(db) {
    return {
        async listUsers(req, res, next) {
            try {
                const users = await db.all(
                    'SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY id DESC'
                );

                res.status(200).json({
                    count: users.length,
                    users
                });
            } catch (error) {
                next(error);
            }
        },

        async listCustomers(req, res, next) {
            try {
                const customers = await db.all(
                    "SELECT id, full_name, email, role FROM users WHERE role = 'customer' AND is_active = 1 ORDER BY full_name"
                );

                res.status(200).json({
                    count: customers.length,
                    customers
                });
            } catch (error) {
                next(error);
            }
        }
    };
}
