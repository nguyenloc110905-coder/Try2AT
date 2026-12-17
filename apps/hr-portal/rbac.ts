/**
 * HRP-010 / HRP-011 / HRP-023:
 * Role-Based Access Control (RBAC), permission matrix, and field-level profile projection
 * for the Try2AT Corporate HR Portal.
 */

export const HR_ROLES = ['employee', 'manager', 'hr_staff', 'hr_admin'] as const;
export type HrRole = (typeof HR_ROLES)[number];

export type HrPermission =
  | 'directory:read'
  | 'profile:read_public'
  | 'profile:read_sensitive'
  | 'profile:edit_self'
  | 'attendance:self'
  | 'attendance:read_subordinates'
  | 'attendance:read_all'
  | 'requests:self'
  | 'requests:approve_subordinates'
  | 'requests:delegate'
  | 'requests:read_all'
  | 'documents:read_public'
  | 'documents:read_own_payslip'
  | 'documents:read_all_payslips'
  | 'hr:manage_employees'
  | 'hr:change_roles'
  | 'hr:import_data'
  | 'reports:generate'
  | 'reports:export_pdf';

/** Complete RBAC permission matrix across the four internal corporate roles (HRP-010). */
export const HR_ROLE_PERMISSIONS: Readonly<Record<HrRole, ReadonlySet<HrPermission>>> = {
  employee: new Set<HrPermission>([
    'directory:read',
    'profile:read_public',
    'profile:edit_self',
    'attendance:self',
    'requests:self',
    'documents:read_public',
    'documents:read_own_payslip',
  ]),
  manager: new Set<HrPermission>([
    'directory:read',
    'profile:read_public',
    'profile:edit_self',
    'attendance:self',
    'attendance:read_subordinates',
    'requests:self',
    'requests:approve_subordinates',
    'requests:delegate',
    'documents:read_public',
    'documents:read_own_payslip',
    'reports:generate',
    'reports:export_pdf',
  ]),
  hr_staff: new Set<HrPermission>([
    'directory:read',
    'profile:read_public',
    'profile:read_sensitive',
    'profile:edit_self',
    'attendance:self',
    'attendance:read_subordinates',
    'attendance:read_all',
    'requests:self',
    'requests:approve_subordinates',
    'requests:delegate',
    'requests:read_all',
    'documents:read_public',
    'documents:read_own_payslip',
    'documents:read_all_payslips',
    'hr:manage_employees',
    'hr:import_data',
    'reports:generate',
    'reports:export_pdf',
  ]),
  hr_admin: new Set<HrPermission>([
    'directory:read',
    'profile:read_public',
    'profile:read_sensitive',
    'profile:edit_self',
    'attendance:self',
    'attendance:read_subordinates',
    'attendance:read_all',
    'requests:self',
    'requests:approve_subordinates',
    'requests:delegate',
    'requests:read_all',
    'documents:read_public',
    'documents:read_own_payslip',
    'documents:read_all_payslips',
    'hr:manage_employees',
    'hr:change_roles',
    'hr:import_data',
    'reports:generate',
    'reports:export_pdf',
  ]),
};

export function isHrRole(value: unknown): value is HrRole {
  return typeof value === 'string' && (HR_ROLES as readonly string[]).includes(value);
}

export function normalizeHrRole(value: unknown): HrRole {
  return isHrRole(value) ? value : 'employee';
}

export function hasHrPermission(role: HrRole, permission: HrPermission): boolean {
  return HR_ROLE_PERMISSIONS[role].has(permission);
}

export interface FullEmployeeProfile {
  id: string;
  tenantId: string;
  employeeCode: string;
  name: string;
  email: string;
  departmentId: string;
  department: string;
  title: string;
  location: string;
  managerId: string | null;
  role: HrRole;
  status: 'active' | 'on_leave' | 'inactive';
  bio: string;
  phone: string;
  startDate: string;
  salaryBand: string;
  taxId: string;
  bankAccountLast4: string;
}

export interface PublicEmployeeProfile {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  departmentId: string;
  department: string;
  title: string;
  location: string;
  managerId: string | null;
  role: HrRole;
  status: 'active' | 'on_leave' | 'inactive';
  bio: string;
}

export interface SensitiveEmployeeProfile extends PublicEmployeeProfile {
  phone: string;
  startDate: string;
  salaryBand: string;
  taxId: string;
  bankAccountLast4: string;
}

/**
 * HRP-023: Project employee fields according to viewer privileges.
 * Sensitive HR fields (compensation band, tax ID, bank info, private phone) are visible
 * ONLY to the employee themselves, `hr_staff`, or `hr_admin` within the same tenant.
 */
export function projectEmployeeProfile(
  employee: FullEmployeeProfile,
  viewer: { id: string; tenantId: string; role: HrRole },
): PublicEmployeeProfile | SensitiveEmployeeProfile {
  const pub: PublicEmployeeProfile = {
    id: employee.id,
    employeeCode: employee.employeeCode,
    name: employee.name,
    email: employee.email,
    departmentId: employee.departmentId,
    department: employee.department,
    title: employee.title,
    location: employee.location,
    managerId: employee.managerId,
    role: employee.role,
    status: employee.status,
    bio: employee.bio,
  };

  const sameTenant = employee.tenantId === viewer.tenantId;
  const canSeeSensitive =
    sameTenant &&
    (employee.id === viewer.id || hasHrPermission(viewer.role, 'profile:read_sensitive'));

  if (!canSeeSensitive) {
    return pub;
  }

  return {
    ...pub,
    phone: employee.phone,
    startDate: employee.startDate,
    salaryBand: employee.salaryBand,
    taxId: employee.taxId,
    bankAccountLast4: employee.bankAccountLast4,
  };
}
