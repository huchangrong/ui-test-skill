export enum CIPermission {
  READ_REPO = 'READ_REPO',
  WRITE_ARTIFACTS = 'WRITE_ARTIFACTS',
  MERGE_PR = 'MERGE_PR',
  CLOSE_PR = 'CLOSE_PR',
  ADMIN = 'ADMIN',
}

export interface PermissionCheckResult {
  permission: CIPermission;
  allowed: boolean;
  reason?: string;
}

const ALLOWED_PERMISSIONS: CIPermission[] = [CIPermission.READ_REPO, CIPermission.WRITE_ARTIFACTS];

const DENIED_REASONS: Record<string, string> = {
  [CIPermission.MERGE_PR]: 'Merging PRs is not permitted in CI',
  [CIPermission.CLOSE_PR]: 'Closing PRs is not permitted in CI',
  [CIPermission.ADMIN]: 'Admin access is not permitted in CI',
};

export async function checkCIPermissions(
  token: string,
  permissions: CIPermission[]
): Promise<PermissionCheckResult[]> {
  if (!token || token.trim().length === 0) {
    return permissions.map((perm) => ({
      permission: perm,
      allowed: false,
      reason: 'No token provided',
    }));
  }

  if (token.startsWith('ghp_') && token.length < 10) {
    return permissions.map((perm) => ({
      permission: perm,
      allowed: false,
      reason: 'Token appears to be malformed',
    }));
  }

  if (token.startsWith('eyJ') && token.split('.').length !== 3) {
    return permissions.map((perm) => ({
      permission: perm,
      allowed: false,
      reason: 'JWT token format invalid',
    }));
  }

  return permissions.map((perm) => {
    if (ALLOWED_PERMISSIONS.includes(perm)) {
      return { permission: perm, allowed: true };
    }
    return { permission: perm, allowed: false, reason: DENIED_REASONS[perm] };
  });
}

export function validateMinimalPermissions(): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  if (!ALLOWED_PERMISSIONS.includes(CIPermission.READ_REPO)) {
    violations.push('READ_REPO permission is required but not granted');
  }
  if (!ALLOWED_PERMISSIONS.includes(CIPermission.WRITE_ARTIFACTS)) {
    violations.push('WRITE_ARTIFACTS permission is required but not granted');
  }
  if (ALLOWED_PERMISSIONS.includes(CIPermission.MERGE_PR)) {
    violations.push('MERGE_PR permission should not be granted');
  }
  if (ALLOWED_PERMISSIONS.includes(CIPermission.CLOSE_PR)) {
    violations.push('CLOSE_PR permission should not be granted');
  }
  if (ALLOWED_PERMISSIONS.includes(CIPermission.ADMIN)) {
    violations.push('ADMIN permission should not be granted');
  }

  return { valid: violations.length === 0, violations };
}
