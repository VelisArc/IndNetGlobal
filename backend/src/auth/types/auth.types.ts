export interface JwtUser {
  id: string;
  email: string;
  organization_id: string;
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
  credential_version?: number;
}
