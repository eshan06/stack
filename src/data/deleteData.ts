/**
 * "Delete my data": the scan log, the avoid list and settings, and any label photos still on
 * the phone. The scan log goes first, because it is the step that can fail: if it does, nothing
 * else has been deleted yet and the screen can say so truthfully. A log that cannot be opened
 * cannot be emptied, so its file is removed instead.
 */
import type { ScanLog } from './scanLog';

export type DeleteSteps = {
  scanLog: () => Promise<ScanLog | null>;
  deleteScanLogFile: () => Promise<void>;
  deletePrefs: () => Promise<void>;
  deletePhotos: (...uris: (string | undefined)[]) => void;
  /** Photos of a label still waiting to be checked. */
  photos: (string | undefined)[];
};

export async function deleteEverything(steps: DeleteSteps): Promise<void> {
  const log = await steps.scanLog();
  if (log) await log.deleteAll();
  else await steps.deleteScanLogFile();
  await steps.deletePrefs();
  steps.deletePhotos(...steps.photos);
}
