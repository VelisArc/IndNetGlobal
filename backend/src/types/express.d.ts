declare global {
  namespace Express {
    interface User {
      id: string;
      sub?: string;
      email: string;
      first_name?: string;
      last_name?: string;
      organization_id: string;
      organizationId: string;
      role: string;
      permissions?: string[];
    }
  }
}

export {};
