import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { CustomField, CustomValue, JournalEntry } from '../../contracts';
import { Choice, Input, useTheme } from '../../ui';
import { matchesMeasure, measureId, measures, profiles, toggleZone } from './health';
import { PainMap } from './PainMap';

export function HealthPanel({ values, fields, disabled, onChange }: {
  values: JournalEntry['customValues'];
  fields: CustomField[];
  disabled: boolean;
  onChange: (values: JournalEntry['customValues']) => void;
}) {
  const { styles } = useTheme();
  const [profile, setProfile] = useState(profiles[0]);
  function change(id: string, value: CustomValue | undefined) {
    const updated = { ...values };
    if (value === '' || value === undefined) delete updated[id];
    else updated[id] = value;
    onChange(updated);
  }
  return <>
    <Text style={styles.muted}>Passez d’un thème à l’autre pour compléter votre journée. Les champs communs sont partagés.</Text>
    <View style={styles.row}>{profiles.map(item =>
      <Choice key={item.title} title={item.title} selected={profile === item} disabled={disabled} onPress={() => setProfile(item)} />
    )}</View>
    {profile.keys.includes('temperature') &&
      <Text style={styles.muted}>Notez la température au réveil, avant de vous lever. Ces observations ne confirment pas une ovulation et ne sont pas un moyen de contraception.</Text>}
    {profile.keys.includes('zones') &&
      <Text style={styles.muted}>Sélectionnez une ou plusieurs zones. Notez l’intensité dans « Votre ressenti ».</Text>}
    {profile.keys.map(key => {
      const measure = measures[key];
      const id = measureId(key);
      const field = fields.find(f => f.id === id);
      const value = values[id];
      if (field && !matchesMeasure(field)) {
        return <Text key={key} style={styles.muted}>{measure.label} · Un champ archivé ou incompatible utilise cet identifiant.</Text>;
      }
      if (measure.kind === 'number' || measure.kind === 'text') {
        return <Input key={key} label={measure.label} value={String(value ?? '')}
          keyboardType={measure.kind === 'number' ? 'decimal-pad' : 'default'}
          onChangeText={text => change(id, text)} />;
      }
      const zones = typeof value === 'string' && value ? value.split(' · ') : [];
      return <View key={key} style={{ gap: 8 }}>
        <Text style={styles.label}>{measure.label}</Text>
        {measure.kind === 'zones' && <PainMap selected={zones} disabled={disabled}
          toggle={zone => change(id, toggleZone(value, zone))} />}
        <View style={styles.row}>
          {measure.options.map((option, index) => {
            const choice = measure.kind === 'scale' ? index : option;
            const zoned = measure.kind === 'zones';
            const selected = zoned ? zones.includes(option) : value === choice;
            return <Choice key={option} title={option} selected={selected} disabled={disabled}
              onPress={() => change(id, zoned ? toggleZone(value, option) : choice)} />;
          })}
          <Choice title="Non renseigné" selected={value === undefined} disabled={disabled} onPress={() => change(id, undefined)} />
        </View>
      </View>;
    })}
    <Text style={styles.muted}>Ces observations servent à préparer un échange avec un professionnel de santé. Elles ne constituent pas un diagnostic.</Text>
  </>;
}
