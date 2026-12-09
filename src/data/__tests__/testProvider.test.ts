/**
 * Public behavior: in a development build, the launch argument -stackTestPerson <name>, else the
 * link stack://dev/account/<name>, picks who the local test mode signs in as (README,
 * "Accounts"). Oracle: worker/src/testIdentity.ts's subject rule, lowercase letters, digits and
 * dashes, up to 64. Rejects: any other link, and a name the API would refuse.
 */
import { DEFAULT_TEST_PERSON, pickTestPerson, testPersonFromPath } from '../account/testProvider';

it('reads the test person from the dev link, however it arrives', () => {
  expect(testPersonFromPath('stack://dev/account/ana')).toBe('ana');
  expect(testPersonFromPath('/dev/account/phone-2')).toBe('phone-2');
  expect(testPersonFromPath('dev/account/Ana/')).toBe('ana');
  expect(testPersonFromPath('exp+stack://--/dev/account/b7?x=1')).toBe('b7');
});

it('ignores other links and names the API would refuse', () => {
  expect(testPersonFromPath('stack://dev/pass/yearly')).toBeNull();
  expect(testPersonFromPath('stack://dev/account/')).toBeNull();
  expect(testPersonFromPath('stack://dev/account/a_b')).toBeNull();
  expect(testPersonFromPath(`stack://dev/account/${'a'.repeat(65)}`)).toBeNull();
});

it('takes the launch argument first, then the link, then "tester"', () => {
  expect(pickTestPerson('maestro-1', 'ana')).toBe('maestro-1');
  expect(pickTestPerson(undefined, 'ana')).toBe('ana');
  expect(pickTestPerson(null, null)).toBe(DEFAULT_TEST_PERSON);
  expect(DEFAULT_TEST_PERSON).toBe('tester');
});

it('skips a launch argument or saved name the API would refuse', () => {
  expect(pickTestPerson('Not Valid', 'ana')).toBe('ana');
  expect(pickTestPerson(42, 'ana')).toBe('ana');
  expect(pickTestPerson('a_b', 'also bad')).toBe(DEFAULT_TEST_PERSON);
});
