/**
 * Check what I read (approved design 4): the label the reader made from the photos, field by
 * field, with anything it was unsure of marked. The person fixes what is wrong; with a barcode
 * the checked label is shared for the next person who scans it, marked as contributed, with
 * the date and no name. Without a barcode it stays on this phone.
 */
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, normalizeBarcode } from '../../core/barcode';
import { addCaffeine, amountText, listsNoCaffeine, parseAmount, setRowAmount, setServing, setText, unsureNote } from '../../core/draftEdit';
import { draftToLabel, type LabelDraft } from '../../core/labelDraft';
import { computeSafety } from '../../core/safety';
import { supplementTitle } from '../../core/supplement';
import { APP_VERSION, contributeLabel } from '../../data/api';
import { PHOTO_KEY, useAppState } from '../../data/AppState';
import { scanLog } from '../../data/scanLogStore';
import { recordScan, supplementRecord } from '../../data/scanRecords';
import { deletePhotos } from '../../features/label/photos';
import { Card, IconButton, PillButton } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { colors, fonts, layout, tint, type } from '../../ui/theme';

type Field = 'name' | 'serving' | 'ingredients' | 'caffeine' | `row-${number}`;

function SeePhoto({ open, onPress, testID }: { open: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.seePhoto} testID={testID}>
      <Icon name="image" size={16} color={colors.muted} strokeWidth={2} />
      <Text style={styles.seePhotoText}>{open ? 'Hide photo' : 'See photo'}</Text>
    </Pressable>
  );
}

function Section({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={type.label}>{label}</Text>
      {right}
    </View>
  );
}

/** One field: label on the left, value on the right, a pencil to edit it in place. */
function FieldRow({
  title,
  value,
  note,
  first,
  editing,
  onEdit,
  onDone,
  testID,
}: {
  title: string;
  value: string;
  note?: string | null;
  first: boolean;
  editing: boolean;
  onEdit: () => void;
  onDone: (text: string) => void;
  testID: string;
}) {
  const unsure = !!note;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${value}${note ? `. ${note}` : ''}. Edit`}
      onPress={editing ? undefined : onEdit}
      style={[styles.row, !first && styles.divider]}
      testID={testID}
    >
      <View style={styles.text}>
        <Text style={unsure ? type.rowTitle : styles.fieldName}>{title}</Text>
        {note ? <Text style={[type.secondary, { color: colors.caution }]}>{note}</Text> : null}
      </View>
      {editing ? (
        <TextInput
          autoFocus
          defaultValue={value === 'None listed' || value === 'Not read' ? '' : value}
          onEndEditing={(e) => onDone(e.nativeEvent.text)}
          returnKeyType="done"
          selectTextOnFocus
          style={[styles.input, styles.valueInput]}
          testID={`${testID}-input`}
        />
      ) : (
        <View style={[styles.valueBox, unsure && styles.valueUnsure]}>
          <Text style={[styles.value, unsure && { color: colors.caution }]}>{value}</Text>
        </View>
      )}
      <Icon name="pencil" size={18} color={unsure ? colors.caution : colors.chevron} strokeWidth={2} />
    </Pressable>
  );
}

export default function CheckWhatIRead() {
  const insets = useSafeAreaInsets();
  const { pendingLabel, setPendingLabel, rememberSupplement, rules, avoidList } = useAppState();
  const [draft, setDraft] = useState<LabelDraft | null>(pendingLabel?.draft ?? null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [photo, setPhoto] = useState<'panel' | 'ingredients' | null>(null);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const saved = useRef(false);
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
    const label = draftToLabel(code, confirmed, date);
    const card = computeSafety(label, rules.safety);
    if (!card) {
      setRefused('Add at least one line from the facts panel.');
      return;
    }
    setSaving(true);
    const log = await scanLog().catch(() => null);
    if (code) {
      const shared = await contributeLabel({ barcode: code, draft: confirmed, appVersion: APP_VERSION });
      void log?.event('label-shared', { outcome: shared }).catch(() => {});
    }
    const key = code ?? PHOTO_KEY;
    rememberSupplement({
      key,
      label,
      own: true,
      at: Date.now(),
      source: { id: 'label-photo', name: 'Your label photos', url: null, license: 'Facts from the label', fetchedAt: new Date().toISOString() },
    });
    await recordScan(log, supplementRecord(label, 'label-photo', card, rules, avoidList));
    saved.current = true;
    if (photos) deletePhotos(photos.panel, photos.ingredients);
    setPendingLabel(null);
    router.replace({ pathname: '/supplement/[key]', params: { key } });
  }, [draft, saving, code, rules, avoidList, rememberSupplement, setPendingLabel, photos]);

  if (!pendingLabel || !draft) return null;

  const amountDone = (index: number) => (text: string) => {
    const row = draft.rows[index];
    const parsed = parseAmount(text, row.unit);
    if (parsed) setDraft(setRowAmount(draft, index, parsed));
    setEditing(null);
  };
  const noCaffeine = listsNoCaffeine(draft);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen} testID="check-what-i-read">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom - 4, 16) + layout.pillHeight + 28, paddingHorizontal: layout.side }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton icon="back" label="Back" strokeWidth={2.2} onPress={() => router.back()} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace({ pathname: '/label/capture', params: code ? { code } : {} })}
            style={({ pressed }) => [styles.retake, pressed && { opacity: 0.7 }]}
            testID="retake"
          >
            <Icon name="camera" size={18} strokeWidth={2.2} />
            <Text style={styles.retakeText}>Retake</Text>
          </Pressable>
        </View>

        <Text style={[type.screenTitle, styles.title]} accessibilityRole="header">
          Check what I read
        </Text>
        <Text style={[type.body, styles.lede]}>
          {code
            ? "Fix anything I got wrong. It's saved for everyone who scans this, with no name on it."
            : 'Fix anything I got wrong. With no barcode, it stays on this phone.'}
        </Text>

        <Section label="PRODUCT" />
        <Card style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Product name, ${draft.name ?? 'not read'}. Edit`}
            onPress={() => setEditing('name')}
            style={styles.row}
            testID="field-name"
          >
            <View style={styles.text}>
              {editing === 'name' ? (
                <TextInput
                  autoFocus
                  defaultValue={supplementTitle(draft)}
                  onEndEditing={(e) => {
                    setDraft(setText(draft, 'name', e.nativeEvent.text));
                    setEditing(null);
                  }}
                  returnKeyType="done"
                  style={[styles.input, type.rowTitle]}
                  testID="field-name-input"
                />
              ) : (
                <Text style={type.rowTitle}>{draft.name ? supplementTitle(draft) : 'Name not read. Add it'}</Text>
              )}
              <Text style={[type.secondary, styles.tabular]}>{barcode ? formatBarcode(barcode) : 'No barcode'}</Text>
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
            onEdit={() => setEditing('serving')}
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
              value={amountText(row)}
              note={unsureNote(draft, `rows.${i}.amount`) ?? unsureNote(draft, `rows.${i}`)}
              editing={editing === `row-${i}`}
              onEdit={() => setEditing(`row-${i}`)}
              onDone={amountDone(i)}
              testID={`field-row-${i}`}
            />
          ))}
          {noCaffeine ? (
            <FieldRow
              first={false}
              title="Caffeine"
              value="None listed"
              editing={editing === 'caffeine'}
              onEdit={() => setEditing('caffeine')}
              onDone={(t) => {
                const parsed = parseAmount(t, 'mg');
                if (parsed) setDraft(addCaffeine(draft, parsed));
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
            accessibilityRole="button"
            accessibilityLabel={`Ingredients, ${draft.otherIngredients ?? 'not read'}. Edit`}
            onPress={() => setEditing('ingredients')}
            style={[styles.row, styles.ingredients]}
            testID="field-ingredients"
          >
            {editing === 'ingredients' ? (
              <TextInput
                autoFocus
                multiline
                defaultValue={draft.otherIngredients ?? ''}
                onEndEditing={(e) => {
                  setDraft(setText(draft, 'otherIngredients', e.nativeEvent.text));
                  setEditing(null);
                }}
                style={[styles.input, styles.ingredientsText, styles.text]}
                testID="field-ingredients-input"
              />
            ) : (
              <Text style={[styles.ingredientsText, styles.text]}>{draft.otherIngredients ?? 'Not read. Add them'}</Text>
            )}
            <Icon name="pencil" size={18} color={colors.chevron} strokeWidth={2} />
          </Pressable>
        </Card>
        {refused ? <Text style={[type.secondary, styles.refused]}>{refused}</Text> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom - 4, 16) }]}>
        <PillButton
          label={code ? 'Looks right. Save it' : 'Looks right. Check it'}
          disabled={saving || editing !== null}
          onPress={() => void save()}
          testID="save-label"
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  retake: { height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  valueBox: { paddingHorizontal: 0, height: 32, justifyContent: 'center' },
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
