# ResolveAI — Authentication, Role Model & Provisioning Guide

## 1. Authentication Architecture
- **Supabase Auth** issues JWT access tokens on email/password sign-in (`POST` via `@supabase/supabase-js`).
- **Session Persistence & Refresh:** The frontend (`DemoContext.tsx`) listens to `supabase.auth.onAuthStateChange` and syncs the user's profile/role from FastAPI (`GET /api/v1/auth/me`).
- **Protected Routes:** When Supabase Auth is configured, `AppShell.tsx` redirects unauthenticated or expired sessions to `/login`.
- **Zero Client-Side Trust:** FastAPI validates every `Bearer` JWT (`HS256`, `audience="authenticated"`, expiry check) and loads the user's `role_name` and `is_active` status directly from `public.profiles` in Supabase.
- **No Public Sign-Up:** There is no public registration or admin-registration endpoint. All users are provisioned by an `Administrator`.

---

## 2. Permission Matrix

| Capability | Administrator | IT Manager | IT Support Engineer | Specialist (DBA / Network / Specialist) | Read Only User |
|---|---|---|---|---|---|
| View incidents, Knowledge Base & Analytics | Yes | Yes | Yes | Yes | Yes |
| Report & update incidents (Open/Investigating/Pending/Resolved) | Yes | Yes | Yes | Yes | No |
| Re-open `Closed` incidents | Yes | Yes | No | No | No |
| Add investigation notes & findings | Yes | Yes | Yes | Yes | No |
| Record unverified resolutions / workarounds | Yes | Yes | Yes | Yes | No |
| Verify resolutions (`is_verified = true`) | Yes | Yes | No | No | No |
| View `audit_logs` | Yes | Yes | No | No | No |
| Provision / update / deactivate users & roles | Yes | No | No | No | No |

---

## 3. First-Administrator Provisioning (One-Time Bootstrap)
1. Apply the SQL files in `database/` (`0001_initial_schema.sql`, `0002_rls_policies.sql`, `0003_seed_synthetic_data.sql`) in your Supabase Cloud **SQL Editor**.
2. In Supabase Dashboard → **Authentication → Users**, click **Add user → Create new user** with your initial Administrator's email and a strong password (check **Auto Confirm User**). Copy the generated User **UID**.
3. In **SQL Editor**, insert the linked `profiles` row:
   ```sql
   insert into public.profiles (id, full_name, email, role_id, department, is_active)
   select
     '<ADMIN_AUTH_USER_UUID>'::uuid,
     'Initial Administrator',
     '<ADMIN_EMAIL>',
     r.id,
     'Core Infrastructure',
     true
   from public.roles r
   where r.role_name = 'Administrator';
   ```
4. Sign in at `/login` with those credentials.

---

## 4. Creating Test Users for Each Role
Once signed in as the `Administrator`:
1. Navigate to **Administration → Users → Provision user**.
2. Create synthetic test users (e.g., `manager@meridianbank.internal` as `IT Manager`, `engineer@meridianbank.internal` as `IT Support Engineer`, `specialist@meridianbank.internal` as `Specialist`, and `auditor@meridianbank.internal` as `Read Only User`).
3. Verify RBAC by testing that `Read Only User` cannot create incidents, `IT Support Engineer` / `Specialist` cannot verify resolutions, and only `Administrator` can provision users.
