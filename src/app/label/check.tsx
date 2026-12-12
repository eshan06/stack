/**
 * Check what I read (approved design 4): the label the reader made from the photos, field by
 * field, with anything it was unsure of marked. The person fixes what is wrong; with a barcode,
 * and signed in, the checked label is shared for the next person who scans it, marked as
 * contributed, with the date and no name. Signed out, or without a barcode, it stays on this
 * phone, and the screen promises no sharing.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, normalizeBarcode } from '../../core/barcode';
import { addCaffeine, amountText, listsNoCaffeine, parseAmount, rowNote, setRowAmount, setServing, setText, unsureNote } from '../../core/draftEdit';
import { draftToLabel, type LabelDraft } from '../../core/labelDraft';
import { computeSafety } from '../../core/safety';
import { labelKey, newLocalId, supplementTitle } from '../../core/supplement';
import { useAccount } from '../../data/account/Account';
import { APP_VERSION, contributeLabel } from '../../data/api';
import { useAppState } from '../../data/AppState';
import { scanLog } from '../../data/scanLogStore';
import { recordScan, supplementRecord } from '../../data/scanRecords';
import { deletePhotos } from '../../features/label/photos';
import { Card, IconButton, PillButton } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { colors, fonts, layout, pillBox, tint, type } from '../../ui/theme';
import { useLayoutHeight } from '../../ui/useLayoutHeight';
import { TopScrim } from '../../ui/TopScrim';
import { nav } from '../../ui/nav';
import { Text, TextInput } from '../../ui/Text';

type Field = 'name' | 'serving' | 'ingredients' | 'caffeine' | `row-${number}`;

function SeePhoto({ open, onPress, testID }: { open: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.seePhoto} testID={testID}>
      <Icon name="image" size={16} color={colors.muted} strokeWidth={2} />
      <Text kind="body" style={styles.seePhotoText}>{open ? 'Hide photo' : 'See photo'}</Text>
    </Pressable>
  );
}

function Section({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text kind="label" style={type.label}>{label}</Text>
      {right}
    </View>
  );
}

/** What an amount field says when it can't read what was typed. */
const AMOUNT_HELP = 'Write a number and a unit, like 23 g.';

/**
 * Opens with its text selected, so typing replaces it. `selectTextOnFocus` doesn't select on iOS
 * when the field focuses itself as it appears, so the selection is set once it has focus.
 */
function EditField({
  initial,
  label,
  style,
  onDone,
  testID,
}: {
  initial: string;
  label: string;
  style: object;
  onDone: (text: string) => void;
  testID: string;
}) {
  const input = useRef<TextInputInstance>(null);
  return (
    <TextInput
      kind="body"
      ref={input}
      autoFocus
      defaultValue={initial}
      onFocus={() => requestAnimationFrame(() => input.current?.setSelection(0, initial.length))}
      onEndEditing={(e) => onDone(e.nativeEvent.text)}
      accessibilityLabel={label}
      returnKeyType="done"
      style={style}
      testID={testID}
    />
  );
}

/**
 * One field: label on the left, value on the right, a pencil to edit it in place.
 * `onDone` returns false when it can't use the text; the field then stays open with `error`.
 */
function FieldRow({
  title,
  value,
  note,
  error,
  first,
  editing,
  onEdit,
  onDone,
  testID,
}: {
  title: string;
  value: string;
  note?: string | null;
  error?: string | null;
  first: boolean;
  editing: boolean;
  onEdit: () => void;
  onDone: (text: string) => void;
  testID: string;
}) {
  const shown = error ?? note;
  const unsure = !!shown;
  return (
    <Pressable
      // While it is open the row stops being one button, so a screen reader reaches the text box.
      accessible={!editing}
      accessibilityRole="button"
      accessibilityLabel={sentences(`${title}, ${value}`, shown, 'Edit')}
      onPress={editing ? undefined : onEdit}
      style={[styles.row, !first && styles.divider]}
      testID={testID}
    >
      <View style={styles.text}>
        <Text kind="body" style={unsure ? type.rowTitle : styles.fieldName}>{title}</Text>
        {shown ? <Text kind="body" style={[type.secondary, { color: colors.caution }]}>{shown}</Text> : null}
      </View>
      {editing ? (
        <EditField
          initial={value === 'None listed' || value === 'Not read' ? '' : value}
          label={title}
          onDone={onDone}
          style={[styles.input, styles.valueInput]}
          testID={`${testID}-input`}
        />
      ) : (
        <View style={[styles.valueBox, unsure && styles.valueUnsure]}>
          <Text kind="body" style={[styles.value, unsure && { color: colors.caution }]}>{value}</Text>
        </View>
      )}
      <Icon name="pencil" size={18} color={unsure ? colors.caution : colors.chevron} strokeWidth={2} />
    </Pressable>
  );
}

export default function CheckWhatIRead() {
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { pendingLabel, setPendingLabel, rememberSupplement, rules, avoidList } = useAppState();
  const account = useAccount();
  const signedIn = account.status === 'signed-in';
  const accountSession = account.session;
  const [draft, setDraft] = useState<LabelDraft | null>(pendingLabel?.draft ?? null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [photo, setPhoto] = useState<'panel' | 'ingredients' | null>(null);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // An amount that couldn't be read keeps its field open, saying so.
  const [amountError, setAmountError] = useState<string | null>(null);
  const saved = useRef(false);
  // The pill grows when large text wraps its label; the last card stays clear of it.
  const [pillHeight, onPillLayout] = useLayoutHeight(layout.pillHeight);
  const photos = pendingLabel?.photos;

  // Leaving without saving: the photos go.
  useEffect(
    () => () => {
      if (!saved.current && photos) deletePhotos(photos.panel, photos.ingredients);
    },
    [photos],
  );

  const code = pendingLabel?.code ?? null;
  const barcode = code ? normalizeBarcode(code) : null;

  const save = useCallback(async () => {
    if (!draft || saving) return;
    const confirmed: LabelDraft = { ...draft, unsure: [] };
    const date = new Date().toISOString().slice(0, 10);
    const drafted = draftToLabel(code, confirmed, date);
    const label = code ? drafted : { ...drafted, localId: newLocalId() };
    const card = computeSafety(label, rules.safety);
    if (!card) {
      setRefused('Add at least one line from the facts panel.');
      return;
    }
    setSaving(true);
    const log = await scanLog().catch(() => null);
    // Only a signed-in person shares a label: two accounts must agree before others see it.
    const session = code ? accountSession() : null;
    if (code && session) {
      const shared = await contributeLabel({ barcode: code, draft: confirmed, appVersion: APP_VERSION }, session);
      void log?.event('label-shared', { outcome: shared }).catch(() => {});
    }
    const key = labelKey(label)!;
    const source = { id: 'label-photo', name: 'Your label photos', url: null, license: 'Facts from the label', fetchedAt: new Date().toISOString() } as const;
    rememberSupplement({ key, label, own: true, at: Date.now(), source });
    await recordScan(log, supplementRecord(label, source, card, rules, avoidList));
    saved.current = true;
    if (photos) deletePhotos(photos.panel, photos.ingredients);
    setPendingLabel(null);
    nav.replace({ pathname: '/supplement/[key]', params: { key } });
  }, [draft, saving, code, accountSession, rules, avoidList, rememberSupplement, setPendingLabel, photos]);

  if (!pendingLabel || !draft) return null;

  const edit = (field: Field) => {
    setAmountError(null);
    setEditing(field);
  };
  const amountDone = (index: number) => (text: string) => {
    const parsed = parseAmount(text, draft.rows[index].unit);
    if (!parsed) return setAmountError(AMOUNT_HELP);
    setAmountError(null);
    setDraft(setRowAmount(draft, index, parsed));
    setEditing(null);
  };
  const noCaffeine = listsNoCaffeine(draft);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen} testID="check-what-i-read">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom - 4, 16) + pillHeight + 28, paddingHorizontal: layout.side }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton icon="back" label="Back" strokeWidth={2.2} onPress={() => nav.back()} />
          <Pressable
            accessibilityRole="button"
            onPress={() => nav.replace({ pathname: '/label/capture', params: code ? { code } : {} })}
            style={({ pressed }) => [styles.retake, pressed && { opacity: 0.7 }]}
            testID="retake"
          >
            <Icon name="camera" size={18} strokeWidth={2.2} />
            <Text kind="body" style={styles.retakeText}>Retake</Text>
          </Pressable>
        </View>

        <Text kind="title" style={[type.screenTitle, styles.title]} accessibilityRole="header">
          Check what I read
        </Text>
        <Text kind="body" style={[type.body, styles.lede]}>
          {!code
            ? 'Fix anything I got wrong. With no barcode, it stays on this phone.'
            : signedIn
              ? 'Fix anything I got wrong. Others see it once a second photo of this product matches, with no name on it.'
              : 'Fix anything I got wrong.'}
        </Text>

        <Section label="PRODUCT" />
        <Card style={styles.card}>
          <Pressable
            accessible={editing !== 'name'}
            accessibilityRole="button"
            accessibilityLabel={sentences(`Product name, ${draft.name ?? 'not read'}`, 'Edit')}
            onPress={() => edit('name')}
            style={styles.row}
            testID="field-name"
          >
            <View style={styles.text}>
              {editing === 'name' ? (
                <EditField
                  initial={draft.name ? supplementTitle(draft) : ''}
                  label="Product name"
                  onDone={(text) => {
                    setDraft(setText(draft, 'name', text));
                    setEditing(null);
                  }}
                  style={[styles.input, type.rowTitle]}
                  testID="field-name-input"
                />
              ) : (
                <Text kind="body" style={type.rowTitle}>{draft.name ? supplementTitle(draft) : 'Name not read. Add it'}</Text>
              )}
              <Text kind="body" style={[type.secondary, styles.tabular]}>{barcode ? formatBarcode(barcode) : 'No barcode'}</Text>
            </View>
            <Icon name="pencil" size={18} color={colors.chevron} strokeWidth={2} />
          </Pressable>
        </Card>

        <Section label="FACTS PANEL" right={<SeePhoto open={photo === 'panel'} onPress={() => setPhoto(photo === 'panel' ? null : 'panel')} testID="see-panel" />} />
        {photo === 'panel' && photos ? <Image source={{ uri: photos.panel }} style={styles.photo} resizeMode="contain" accessibilityLabel="Your photo of the facts panel" /> : null}
        <Card style={styles.card}>
          <FieldRow
            first
            title="Serving"
            value={draft.servingLabel ?? 'Not read'}
            note={unsureNote(draft, 'servingLabel')}
            editing={editing === 'serving'}
            onEdit={() => edit('serving')}
            onDone={(t) => {
              setDraft(setServing(draft, t));
              setEditing(null);
            }}
            testID="field-serving"
          />
          {draft.rows.map((row, i) => (
            <FieldRow
              key={`${row.name}-${i}`}
              first={false}
              title={row.blend ? `${row.name} (${row.members.length} inside)` : row.name}
              value={row.amount === null && !row.blend ? 'Not read' : amountText(row)}
              note={rowNote(draft, i)}
              error={editing === `row-${i}` ? amountError : null}
              editing={editing === `row-${i}`}
              onEdit={() => edit(`row-${i}`)}
              onDone={amountDone(i)}
              testID={`field-row-${i}`}
            />
          ))}
          {noCaffeine ? (
            <FieldRow
              first={false}
              title="Caffeine"
              value="None listed"
              error={editing === 'caffeine' ? amountError : null}
              editing={editing === 'caffeine'}
              onEdit={() => edit('caffeine')}
              onDone={(t) => {
                const parsed = parseAmount(t, 'mg');
                if (!parsed) return setAmountError(AMOUNT_HELP);
                setAmountError(null);
                setDraft(addCaffeine(draft, parsed));
                setEditing(null);
              }}
              testID="field-caffeine"
            />
          ) : null}
        </Card>

        <Section
          label="INGREDIENTS"
          right={<SeePhoto open={photo === 'ingredients'} onPress={() => setPhoto(photo === 'ingredients' ? null : 'ingredients')} testID="see-ingredients" />}
        />
        {photo === 'ingredients' && photos ? (
          <Image source={{ uri: photos.ingredients }} style={styles.photo} resizeMode="contain" accessibilityLabel="Your photo of the ingredient list" />
        ) : null}
        <Card style={styles.card}>
          <Pressable
            accessible={editing !== 'ingredients'}
            accessibilityRole="button"
            accessibilityLabel={sentences(`Ingredients, ${draft.otherIngredients ?? 'not read'}`, 'Edit')}
            onPress={() => edit('ingredients')}
            style={[styles.row, styles.ingredients]}
            testID="field-ingredients"
          >
            {editing === 'ingredients' ? (
              <TextInput
                kind="body"
                autoFocus
                multiline
                accessibilityLabel="Ingredients"
                defaultValue={draft.otherIngredients ?? ''}
                onEndEditing={(e) => {
                  setDraft(setText(draft, 'otherIngredients', e.nativeEvent.text));
                  setEditing(null);
                }}
                style={[styles.input, styles.ingredientsText, styles.text]}
                testID="field-ingredients-input"
              />
            ) : (
              <Text kind="body" style={[styles.ingredientsText, styles.text]}>{draft.otherIngredients ?? 'Not read. Add them'}</Text>
            )}
            <Icon name="pencil" size={18} color={colors.chevron} strokeWidth={2} />
          </Pressable>
        </Card>
        {refused ? <Text kind="body" style={[type.secondary, styles.refused]}>{refused}</Text> : null}
      </Animated.ScrollView>
      {/* The top bar scrolls away here, so only the status bar needs covering. */}
      <TopScrim scrollY={scrollY} height={insets.top + 16} solid={0.7} fadeOver={24} />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom - 4, 16) }]}>
        <PillButton
          label={code ? 'Looks right. Save it' : 'Looks right. Check it'}
          disabled={saving || editing !== null}
          onPress={() => void save()}
          onLayout={onPillLayout}
          testID="save-label"
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Joins parts into sentences for a screen reader, adding a full stop only where one is missing. */
function sentences(...parts: (string | null | undefined)[]): string {
  return parts
    .filter((p): p is string => !!p && p.trim() !== '')
    .map((p) => p.trim().replace(/[.!?]*$/, (end) => end || '.'))
    .join(' ');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  retake: { ...pillBox(36, { fontSize: 14 }), paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', flexDirection: 'row', alignItems: 'center', gap: 8 },
  retakeText: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text },
  title: { marginTop: 20 },
  lede: { marginTop: 8 },
  section: { marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  seePhoto: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  seePhotoText: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
  photo: { marginTop: 8, height: 260, borderRadius: layout.cardRadius, backgroundColor: colors.surface },
  card: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 56 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  fieldName: { fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 20, color: colors.muted },
  valueBox: { paddingHorizontal: 0, ...pillBox(32, { fontSize: 15 }, 1.5), justifyContent: 'center' },
  valueUnsure: { paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: colors.caution, backgroundColor: tint(colors.caution, 0.08) },
  value: { fontFamily: fonts.manrope800, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  input: { padding: 0, color: colors.text },
  valueInput: {
    minWidth: 90,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.surface2,
    fontFamily: fonts.manrope800,
    fontSize: 15,
    textAlign: 'right',
  },
  ingredients: { alignItems: 'flex-start' },
  ingredientsText: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 20, color: colors.text },
  refused: { marginTop: 12, color: colors.bad },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: layout.side, backgroundColor: colors.background },
});
