/**
 * True only when the server explicitly says this QR was already scanned for the caller's stage.
 *
 * Do NOT infer a duplicate from HTTP 409 or from the word "already" in the message: the scan
 * endpoints also use 409 for non-duplicates (PLANT_LABELLING_INCOMPLETE, CAMPAIGN_NOT_ACTIVE,
 * "campaign is already completed"). Treating those as duplicates showed "Already Scanned" to a
 * distributor whose can the plant had scanned but not yet finished labelling, and then blocked
 * that QR locally until the app restarted.
 */
export function isDuplicateScanError(err: any): boolean {
  const data = err?.response?.data;
  return Boolean(
    data?.already_scanned ||
      data?.is_rescan ||
      data?.code === 'QR_ALREADY_SCANNED'
  );
}
