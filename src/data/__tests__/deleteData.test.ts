import { deleteEverything, type DeleteSteps } from '../deleteData';
import type { ScanLog } from '../scanLog';

function steps(log: Partial<ScanLog> | null, over: Partial<DeleteSteps> = {}) {
  const calls: string[] = [];
  const s: DeleteSteps = {
    scanLog: async () => (log as ScanLog | null),
    deleteScanLogFile: async () => void calls.push('file'),
    deletePrefs: async () => void calls.push('prefs'),
    deletePhotos: (...uris) => void calls.push(`photos:${uris.filter(Boolean).join(',')}`),
    photos: ['file:///panel.jpg', 'file:///ingredients.jpg'],
    ...over,
  };
  return { s, calls };
}

describe('delete my data', () => {
  it('empties the scan log, the preferences and the photos of a label still waiting', async () => {
    const { s, calls } = steps({ deleteAll: async () => void 0 });
    await deleteEverything(s);
    expect(calls).toEqual(['prefs', 'photos:file:///panel.jpg,file:///ingredients.jpg']);
  });

  it('removes the log file when the log could not be opened', async () => {
    const { s, calls } = steps(null);
    await deleteEverything(s);
    expect(calls).toEqual(['file', 'prefs', 'photos:file:///panel.jpg,file:///ingredients.jpg']);
  });

  it('fails before anything else is deleted when the scan log cannot be emptied', async () => {
    const { s, calls } = steps({
      deleteAll: async () => {
        throw new Error('disk full');
      },
    });
    await expect(deleteEverything(s)).rejects.toThrow('disk full');
    expect(calls).toEqual([]);
  });
});
