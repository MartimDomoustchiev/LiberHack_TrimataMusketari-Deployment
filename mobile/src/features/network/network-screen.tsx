import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { Card, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadNetwork, NetworkUnavailable, type NetworkData } from './data';
import { NetIcon } from './icons';
import {
  avatarUrl, discover, displayName, groupConnections, matchTags, networkable, otherId, relationshipWith,
  type Connection, type Person, type RoleFilter,
} from './model';
import { strings } from './strings';
import {
  Avatar, Button, CenteredState, ConnectionControls, Field, Notice, PersonCard, SectionTitle, Segments, Tag,
} from './ui';
import { useConnectionActions } from './use-connection-actions';
import { useResource } from './use-resource';

type Tab = 'connections' | 'incoming' | 'sent' | 'discover';
const TABS: Tab[] = ['connections', 'incoming', 'sent', 'discover'];
const isTab = (value: unknown): value is Tab => typeof value === 'string' && (TABS as string[]).includes(value);

export default function NetworkScreen() {
  const labels = useFeatureStrings(strings);
  const { session } = useApp();
  const viewer = session?.user.id ?? '';
  const params = useLocalSearchParams<{ tab?: string }>();
  const [chosen, setChosen] = useState<Tab | null>(isTab(params.tab) ? params.tab : null);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('');

  const load = useCallback(() => loadNetwork(viewer), [viewer]);
  const resource = useResource(load);
  const actions = useConnectionActions(resource.reload);
  const data = resource.value;

  const title = <Stack.Screen options={{ title: labels.networkTitle }} />;
  if (!data) {
    if (resource.loading) return <>{title}<CenteredState loading text={labels.loading} /></>;
    const text = resource.error instanceof NetworkUnavailable ? labels.notReady : labels.loadError;
    const retry = () => void resource.reload();
    return <>{title}<CenteredState text={text} actionLabel={labels.retry} onAction={retry} /></>;
  }

  const groups = groupConnections(viewer, data.rows);
  const tab: Tab = chosen ?? (groups.incoming.length ? 'incoming' : 'connections');
  const nameOf = (person: Person) => displayName(person, viewer, labels.anonymous);
  const open = (id: string) => router.push(`/people/${id}` as Href);

  function controls(person: Person, allowRemove = false) {
    if (!networkable(person)) return null;
    const state = relationshipWith(viewer, person.id, data!.rows);
    const connection = state.kind === 'none' ? null : state.id;
    return <ConnectionControls state={state} name={nameOf(person)} labels={labels} allowRemove={allowRemove}
      busy={actions.busy === person.id} feedback={actions.feedback[person.id]}
      onSend={note => actions.send(person.id, note)}
      onRespond={accept => connection && actions.respond(person.id, connection, accept)}
      onRemove={() => connection && actions.remove(person.id, connection)}
      onMessage={() => router.push(`/messages/${person.id}` as Href)} />;
  }

  function card(person: Person, allowRemove = false, tags?: string[]) {
    return <PersonCard key={person.id} person={person} name={nameOf(person)} labels={labels} tags={tags}
      avatar={avatarUrl(process.env.EXPO_PUBLIC_SUPABASE_URL, person, viewer)} onOpen={() => open(person.id)}>
      {controls(person, allowRemove)}
    </PersonCard>;
  }

  const listOf = (rows: Connection[], allowRemove = false) => rows.flatMap(row => {
    const person = data.byId.get(otherId(viewer, row));
    return person ? [card(person, allowRemove)] : [];
  });

  return <Screen refreshControl={<RefreshControl refreshing={resource.refreshing}
    onRefresh={() => void resource.refresh()} tintColor={theme.brand} />}>
    {title}
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={styles.heading}>{labels.heading}</Text>
      <Text style={styles.text}>{labels.sub}</Text>
    </View>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <NetIcon name="shield" size={17} color={theme.violet} />
      <Text style={{ ...styles.muted, flex: 1, fontFamily: 'Onest_600SemiBold' }}>{labels.safety}</Text>
    </View>
    {!data.me.is_discoverable && <Notice tone="warm" icon="eye" text={labels.hiddenNote}>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button variant="soft" label={labels.settings} onPress={() => router.push('/settings' as Href)} />
      </View>
    </Notice>}
    {resource.error ? <Notice tone="error" text={labels.staleError} /> : null}

    <Segments value={tab} onChange={setChosen} options={[
      { value: 'connections', label: labels.tabs.connections },
      { value: 'incoming', label: labels.tabs.incoming, badge: groups.incoming.length },
      { value: 'sent', label: labels.tabs.sent },
      { value: 'discover', label: labels.tabs.discover },
    ]} />

    {tab === 'incoming' && <View style={{ gap: 12 }}>
      <SectionTitle count={groups.incoming.length}>{labels.requests}</SectionTitle>
      {groups.incoming.length ? listOf(groups.incoming) : <Text style={styles.muted}>{labels.noIncoming}</Text>}
    </View>}

    {tab === 'connections' && <View style={{ gap: 12 }}>
      <SectionTitle count={groups.connections.length}>{labels.connections}</SectionTitle>
      {groups.connections.length ? listOf(groups.connections, true) : <Card>
        <Text style={styles.text}>{labels.noConnections}</Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button variant="soft" icon="search" label={labels.find} onPress={() => setChosen('discover')} />
        </View>
      </Card>}
    </View>}

    {tab === 'sent' && <SentList data={data} viewer={viewer} rows={groups.sent} nameOf={nameOf} open={open}
      actions={actions} labels={labels} />}

    {tab === 'discover' && <Discover data={data} viewer={viewer} query={query} setQuery={setQuery} role={role}
      setRole={setRole} labels={labels} card={card} />}
  </Screen>;
}

type Labels = typeof strings.en;

function SentList({ data, viewer, rows, nameOf, open, actions, labels }: {
  data: NetworkData; viewer: string; rows: Connection[]; nameOf: (person: Person) => string;
  open: (id: string) => void; actions: ReturnType<typeof useConnectionActions>; labels: Labels;
}) {
  return <View style={{ gap: 12 }}>
    <SectionTitle count={rows.length}>{labels.sent}</SectionTitle>
    {rows.length === 0 ? <Text style={styles.muted}>{labels.noSent}</Text> : <Card style={{ gap: 0,
      paddingVertical: 4 }}>
      {rows.map((row, index) => {
        const person = data.byId.get(row.addressee_id);
        const name = person ? nameOf(person) : labels.someone;
        const avatar = person ? avatarUrl(process.env.EXPO_PUBLIC_SUPABASE_URL, person, viewer) : null;
        const feedback = actions.feedback[row.addressee_id];
        return <View key={row.id} style={{ paddingVertical: 12, gap: 8,
          borderTopWidth: index ? 1 : 0, borderColor: theme.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable accessibilityRole="link" accessibilityLabel={labels.openProfile(name)} disabled={!person}
              onPress={() => open(row.addressee_id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minHeight: 44 }}>
              <Avatar name={name} uri={avatar} size={36} />
              <Text numberOfLines={1} style={{ ...styles.bold, flex: 1 }}>{name}</Text>
            </Pressable>
            {row.status === 'pending'
              ? <Button variant="ghost" label={labels.withdraw} busy={actions.busy === row.addressee_id}
                accessibilityLabel={`${labels.withdraw}: ${name}`}
                onPress={() => actions.remove(row.addressee_id, row.id)} />
              : null}
          </View>
          <View style={{ alignSelf: 'flex-start' }}><Tag tone="cream" icon="time" label={labels.pending} /></View>
          {feedback && <Text style={{ ...styles.muted, color: theme.danger }}>{feedback.text}</Text>}
        </View>;
      })}
    </Card>}
  </View>;
}

function Discover({ data, viewer, query, setQuery, role, setRole, labels, card }: {
  data: NetworkData; viewer: string; query: string; setQuery: (value: string) => void; role: RoleFilter;
  setRole: (value: RoleFilter) => void; labels: Labels;
  card: (person: Person, allowRemove?: boolean, tags?: string[]) => React.ReactElement;
}) {
  const linked = useMemo(() => new Set(data.rows.map(row => otherId(viewer, row))), [data.rows, viewer]);
  const ranked = useMemo(() => discover(data.me, data.people, linked, query, role),
    [data.me, data.people, linked, query, role]);
  const roles: { value: RoleFilter; label: string }[] = [
    { value: '', label: labels.roleAll },
    { value: 'youth', label: labels.roleYouth },
    { value: 'experienced', label: labels.roleMentors },
  ];
  return <View style={{ gap: 12 }}>
    <SectionTitle>{labels.find}</SectionTitle>
    <Field icon="search" value={query} onChange={setQuery} placeholder={labels.searchPh}
      label={labels.searchLabel} max={100} />
    <View accessibilityRole="radiogroup" accessibilityLabel={labels.roleLabel}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {roles.map(option => {
        const active = option.value === role;
        return <Pressable key={option.value || 'all'} accessibilityRole="radio" accessibilityLabel={option.label}
          accessibilityState={{ checked: active }} onPress={() => setRole(option.value)}
          style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center',
            borderWidth: 1, borderColor: active ? theme.brand : theme.border,
            backgroundColor: active ? theme.softOrange : theme.card }}>
          <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 13,
            color: active ? theme.brand : theme.text }}>
            {option.label}
          </Text>
        </Pressable>;
      })}
    </View>
    <Text style={{ ...styles.muted, fontFamily: 'Onest_700Bold' }}>
      {query.trim() || role ? labels.results : labels.suggested}
    </Text>
    {ranked.length === 0
      ? <Notice icon="people" text={labels.noResults} />
      : ranked.map(({ person, match }) => card(person, false, matchTags(match, labels.reason)))}
  </View>;
}
