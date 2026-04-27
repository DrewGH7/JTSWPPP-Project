import { queryOne } from '@/lib/db';
import { ok, notFound, serverError } from '@/lib/api';
import { requireAuth } from '@/lib/require-auth';

interface UserRow {
    uuid: string;
    email: string;
    first_name: string;
    last_name: string;
    privilege: string;
    company_id: string | null;
    company_name: string | null;
    company_contact_phone: string | null;
    company_review_status: 'pending_review' | 'active' | 'archived' | null;
    sites_assigned: string[] | null;
    created_at: string;
}

// GET /api/auth/me
export const GET = requireAuth(async (session) => {
    try {
        const user = await queryOne<UserRow>(
            `SELECT
         u.uuid,
         u.email,
         u.first_name,
         u.last_name,
         u.privilege,
         u.company_id,
         c.name AS company_name,
         c.contact_phone AS company_contact_phone,
         c.review_status AS company_review_status,
         u.sites_assigned,
         u.created_at
       FROM "Users" u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.uuid = $1`,
            [session.userId],
        );

        if (!user) {
            return notFound('User not found');
        }

        return ok(user);
    } catch (err) {
        return serverError(err);
    }
});
