import { TERMS } from '../../core/legal';
import { LegalDocPage } from '../../features/legal/LegalDocPage';

/** The terms of use (approved M6 board 13c). */
export default function Terms() {
  return <LegalDocPage doc={TERMS} />;
}
