interface UserIdentity {
  id?: string | null;
  firstname?: string | null;
  lastname?: string | null;
  username?: string | null;
}

/**
 * Single display convention for a user across the broadcast admin surface:
 * full name first, then @username, then the raw id as a last resort.
 *
 * The recipient drill-down renders the raw id only in a tooltip, so this helper
 * MUST never return an empty string (that would render a blank row).
 */
export function formatUserLabel(user: UserIdentity): string {
  const name = [user.firstname, user.lastname]
    .filter((part): part is string => Boolean(part))
    .join(' ')
    .trim();

  return name || user.username || user.id || 'Unknown user';
}
