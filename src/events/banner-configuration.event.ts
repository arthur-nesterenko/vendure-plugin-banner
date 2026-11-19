import { ID, RequestContext, VendureEvent } from '@vendure/core';

/** @category Events */
export type BannerConfigurationEventType = 'created' | 'updated' | 'deleted';

/**
 * @description
 * Published when a banner configuration is created, updated or deleted.
 *
 * @category Events
 */
export class BannerConfigurationEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public configurationId: ID,
        public type: BannerConfigurationEventType,
    ) {
        super();
    }
}
