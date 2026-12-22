/** Only an authenticated, owned and settled asset can return this signal. */
export class MediaDownloadLimitError extends Error {
  constructor() { super("Private media download allowance exhausted"); this.name = "MediaDownloadLimitError"; }
}

/** Per-account application delivery capacity, not a commercial quota. */
export class MediaDeliveryBusyError extends Error {
  constructor() { super("Private media delivery slots occupied"); this.name = "MediaDeliveryBusyError"; }
}
