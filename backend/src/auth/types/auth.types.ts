export interface JwtUser {
  id: string;
  /** Alias of {@link JwtUser.id} matching JWT `sub` claim used by domain controllers. */
  sub?: string;
  email: string;
  organization_id: string;
  /**
   * camelCase alias of {@link JwtUser.organization_id}.
   *
   * The principal is attached to the request as `req.user`, and the domain
   * reads the tenant under both spellings. Publishing both keeps a single
   * tenant value authoritative instead of letting a misspelt read resolve to
   * `undefined`.
   */
  organizationId?: string;
  role: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  requires2FA?: boolean;
}

export interface JwtPayload {
  sub: string;
  email: string;
  organization_id: string;
  role: string;
  permissions?: string[];
  session_id?: string;
}
