import { PRIVACY } from '../../core/legal';
import { LegalDocPage } from '../../features/legal/LegalDocPage';

/** The privacy policy (approved M6 board 13b). */
export default function Privacy() {
  return <LegalDocPage doc={PRIVACY} />;
}
