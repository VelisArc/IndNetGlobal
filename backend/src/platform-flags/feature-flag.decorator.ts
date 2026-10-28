import { SetMetadata } from '@nestjs/common';

export const FEATURE_FLAG_KEY = 'required_feature_flag';

/** Reject the route with 503 when the named feature flag is disabled. */
export const RequiresFeatureFlag = (key: string) =>
  SetMetadata(FEATURE_FLAG_KEY, key);
