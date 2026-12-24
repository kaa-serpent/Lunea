import React, { useEffect, useState } from 'react';
import { AppState, Pressable, Text } from 'react-native';
import { Button, Card, Icon, useTheme } from '../../ui';
import { Archive, collect, readArchive } from './news';
import { Source } from './Source';

const network = async () => ({ isConnected: navigator.onLine, isInternetReachable: navigator.onLine });
const key = 'ansm.gynecologie.v1';
export function NewsPanel() {
  const { styles, colors } = useTheme();
  const [expanded, toggle] = useState(false);
  const [archive, setArchive] = useState<Archive>({ articles: [] });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timeout: ReturnType<typeof setTimeout>;
    function cancel() {
      clearTimeout(timeout);
      controller.abort();
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        if (!signal.aborted && pending) setStatus('Actualisation interrompue.');
        cancel();
        setBusy(false);
      }
    });
    let pending = false;
    async function refresh() {
      let previous: Archive = { articles: [] };
      try {
        previous = readArchive(localStorage.getItem(key));
        setArchive(previous);
      } catch { setStatus('Historique illisible.'); }
      if (AppState.currentState !== 'active') return;
      pending = true;
      setBusy(true);
      setStatus('');
      timeout = setTimeout(() => {
        controller.abort();
        setBusy(false);
        setStatus('Délai dépassé. Historique conservé.');
      }, 12000);
      try {
        const result = await collect(previous, signal, network);
        if (signal.aborted) return;
        if (!result) return setStatus('Hors connexion. Historique conservé.');
        setArchive(result.archive);
        setStatus(result.partial ? 'Actualisation partielle. Certaines sources sont indisponibles.' : '');
        try { localStorage.setItem(key, JSON.stringify(result.archive)); }
        catch { setStatus('Impossible d’enregistrer les actualités sur cet appareil.'); }
      } catch {
        if (!signal.aborted) setStatus('Actualités indisponibles. Historique conservé.');
      } finally {
        pending = false;
        clearTimeout(timeout);
        if (!signal.aborted) setBusy(false);
      }
    }
    void refresh();
    return () => { subscription.remove(); cancel(); };
  }, [attempt]);

  return <Card>
    <Pressable accessibilityRole="button" aria-expanded={expanded} onPress={() => toggle(!expanded)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
      <Icon name="newspaper-outline" size={20} color={colors.accent} />
      <Text style={[styles.label, { flex: 1 }]}>Actualités de l’ANSM ({archive.articles.length})</Text>
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.accent} />
    </Pressable>
    <Text accessibilityLiveRegion="polite" style={styles.muted}>{busy ? 'Actualisation…' : status ||
      (archive.articles.length ? 'Historique sur cet appareil' : 'Aucune publication correspondante aujourd’hui.')}</Text>
    {expanded && <>
    <Text style={styles.muted}>Flux du jour filtrés à l’ouverture de Pilules. Les publications des jours manqués peuvent être absentes. Le serveur de Lunea relaie ces flux : l’ANSM ne voit pas votre adresse IP, sauf si vous ouvrez une publication sur son site.</Text>
    {archive.updated !== undefined && <Text style={styles.muted}>Dernière synchronisation complète le {new Date(archive.updated).toLocaleString('fr-FR')}</Text>}
    <Button title="Actualiser" variant="secondary" disabled={busy} onPress={() => retry(n => n + 1)} />
    {archive.articles.map(a => <Source key={a.url} url={a.url}
      label={new Date(a.date).toLocaleDateString('fr-FR') + ' · ' + a.category + ' — ' + a.title} />)}
    </>}
  </Card>;
}
