import { apiDeleteAuth, apiGetAuth, apiPatchAuth, apiPostAuth } from '@/api/client';
import { StaffRole } from '@/data/auth';

export type StaffMember = {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  active: boolean;
  created_at: string | null;
};

// aib_v2 restricts creatable/assignable roles to this set — 'owner' is
// managed separately (there is exactly one owner, seeded at signup).
export const ASSIGNABLE_ROLES: StaffRole[] = ['manager', 'cashier', 'kitchen', 'rider', 'staff'];

export function listStaff(): Promise<StaffMember[]> {
  return apiGetAuth<StaffMember[]>('/api/staff');
}

export function createStaff(input: {
  username: string;
  display_name: string;
  password: string;
  role: StaffRole;
}): Promise<StaffMember> {
  return apiPostAuth<StaffMember>('/api/staff', input);
}

export function updateStaff(
  userId: string,
  changes: Partial<{ display_name: string; role: StaffRole; password: string; active: boolean }>
): Promise<{ ok: boolean }> {
  return apiPatchAuth<{ ok: boolean }>(`/api/staff/${userId}`, changes);
}

export function deactivateStaff(userId: string): Promise<{ ok: boolean }> {
  return apiDeleteAuth<{ ok: boolean }>(`/api/staff/${userId}`);
}
