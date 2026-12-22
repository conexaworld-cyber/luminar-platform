/** Only an authenticated, owned and settled asset can return this signal. */
export class MediaDownloadLimitError extends Error {
  constructor() { super("Private media download allowance exhausted"); this.name = "MediaDownloadLimitError"; }
}
