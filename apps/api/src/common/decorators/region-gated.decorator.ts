import { SetMetadata } from '@nestjs/common';

export const IS_REGION_GATED_KEY = 'isRegionGated';
export const RegionGated = () => SetMetadata(IS_REGION_GATED_KEY, true);
