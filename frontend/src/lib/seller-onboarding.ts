import { apiGet, apiPost } from '@/lib/api';

export const SELLER_COMPANY_NOTIFICATION = 'seller_company_onboarding';
export const SELLER_LISTING_NOTIFICATION = 'seller_listing_onboarding';

interface SellerNotification {
  id: string;
  type: string;
  is_read: boolean;
}

export async function markSellerOnboardingNotificationsRead(
  types: string[],
): Promise<void> {
  try {
    const response = await apiGet<SellerNotification[]>('/private/notifications');
    const notifications = Array.isArray(response) ? response : [];
    await Promise.allSettled(
      notifications
        .filter(
          (notification) =>
            types.includes(notification.type) && !notification.is_read,
        )
        .map((notification) =>
          apiPost(
            '/private/notifications/' + notification.id + '/read',
            {},
          ),
        ),
    );
  } catch {
    // Onboarding can complete even if a notification read receipt fails.
  }
}
