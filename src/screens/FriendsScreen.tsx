import { ContactFriendsCard } from '../components/ContactFriends';
import { AdCard } from '../components/Ads';
import { useResetIn } from '../lib/useResetIn';
import { Glow, useSpotlight } from '../components/Spotlight';
import React, { useEffect, useState } from 'react';
import { ChatList, GuildChatRow, useFriendUnread } from '../components/Chat';
import { useChat } from '../state/ChatContext';
import { TowerCard } from '../components/TowerScreen';
import WildCard from '../components/WildCard';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../components/ScaledText';
import { useFriends, type Friend, type Trainer } from '../state/FriendsContext';
import { Button, Card, SectionHead } from '../components/ui';
import PetSprite from '../components/PetSprite';
import FriendSheet from '../components/FriendSheet';
import { useOverlay } from '../components/Overlay';
import { buzz } from '../components/fx';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { GIFTS_PER_DAY, GIFT_COINS } from '../game/actions';
import { activeToday, copyText, lastSeen, shareInvite } from './friendsShared';
import TypeChart from '../components/TypeChart';
import { ELEMENT_COLOR } from '../game/battle';
import { ArenaCard, LiveBattlesCard, BattleTiles, TradesCard } from '../components/SocialPanels';
import { useLive } from '../state/LiveBattleContext';
import RankedCard from '../components/RankedCard';
import TeamCard from '../components/TeamCard';
import RanksCard from '../components/RanksCard';
import RankTag from '../components/RankTag';
import { AccountLevelCard } from '../components/AccountLevel';
import { markSeenNew, useIsNew } from '../lib/newDots';
import GuildTag, { PlayerLevel } from '../components/GuildTag';
import FashionShow from '../components/FashionShow';
import { HIDDEN } from '../game/features';
import { SocialIcon } from '../components/SocialIcons';
import { Icon, IconTile } from '../components/Icon';
import { LockedCard } from '../components/Unlocks';
import { useGame } from '../state/GameContext';
import * as U from '../game/unlocks';

const SECTIONS = [
  { id: 'friends', label: 'Friends' },
  { id: 'chat', label: 'Chat' },
  { id: 'team', label: 'Guild' },
  { id: 'ranks', label: 'Ranks' },
  { id: 'battle', label: 'Battle' },
  { id: 'show', label: 'Show' },
] as const;
const VISIBLE_SECTIONS = SECTIONS.filter((x) => !(x.id === 'show' && HIDDEN.fashionShow));

export default function FriendsScreen({ initialAdd, onUsedInitialAdd, initialGuild, onUsedInitialGuild }: { initialAdd?: string | null; onUsedInitialAdd?: () => void; initialGuild?: string | null; onUsedInitialGuild?: () => void }) {
  const { waiting: liveWaiting } = useLive();
  const { state } = useGame();
  const resetIn = useResetIn();
  const battlesOpen = U.unlocked(state, 'battles');
  const { unread: chatUnread } = useChat();
  const friendUnread = useFriendUnread();
  const { myCode, friends, incoming, outgoing, loading, error, addFriend, respond, remove, gift, giftsLeft, refresh, tradesForMe } = useFriends();
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const overlay = useOverlay();
  const openFriend = (f: Friend) => overlay.open(<FriendSheet friend={f} onClose={overlay.close} />);
  const [inviteTop, setInviteTop] = useState(false);
  const newChat = useIsNew('groups');
  const newGuild = useIsNew('guild');
  const newRanks = useIsNew('ranks');
  const [section, setSection] = useState<'friends' | 'chat' | 'team' | 'ranks' | 'battle' | 'show'>(initialGuild ? 'team' : 'friends');
  // After an unlock's Try it now, jump to the section that holds it.
  const spot = useSpotlight();
  useEffect(() => {
    if (spot?.id === 'guild') setSection('team');
    else if (spot?.id === 'groups' || spot?.id === 'plaza') setSection('chat');
    else if (spot?.id === 'level') setSection('friends');
    else if (spot?.id === 'ranks') setSection('ranks');
    else if (spot?.id === 'battles' || spot?.id === 'tower') setSection('battle');
  }, [spot?.id]);

  useEffect(() => {
    refresh();
  }, []);

  // Arrived from someone's invite link: fill in their code.
  useEffect(() => {
    if (initialAdd) {
      setTarget(initialAdd);
      setInviteTop(true);
      setAddMsg({ ok: true, text: 'Tap Add to send your friend request.' });
      onUsedInitialAdd?.();
    }
  }, [initialAdd]);

  const submit = async () => {
    setBusy(true);
    const r = await addFriend(target);
    setAddMsg(r);
    if (r.ok) {
      buzz('success');
      setTarget('');
    }
    setBusy(false);
  };

  const invite = (
    <Card>
      <SectionHead title="Add a friend" />
      <View style={styles.row}>
        <TextInput
          style={[styles.input, { flex: 1, minWidth: 0 }]}
          value={target}
          onChangeText={(v) => {
            setTarget(v);
            setAddMsg(null);
          }}
          placeholder="Friend code or trainer name"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="send"
          onSubmitEditing={submit}
          accessibilityLabel="Friend code or trainer name"
        />
        <Button primary label={busy ? 'Adding…' : 'Add'} disabled={busy} onPress={submit} />
      </View>
      {addMsg ? <Text style={[styles.msg, addMsg.ok && styles.ok]}>{addMsg.text}</Text> : null}
      <View style={styles.codeBox}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={font.small}>Or share yours</Text>
          <View style={styles.codeRow}>
            {(myCode ?? '······').split('').map((ch, i) => (
              <View key={i} style={styles.codeChar}>
                <Text style={styles.codeText}>{ch}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      <View style={styles.row}>
        <Button
          primary
          label="Share invite link"
          disabled={!myCode}
          style={{ flex: 1 }}
          onPress={async () => {
            if (!myCode) return;
            const r = await shareInvite(myCode);
            setCodeMsg(r === 'copied' ? 'Invite link copied. Paste it in a text!' : r === 'failed' ? 'Couldn’t open sharing. Tell them your code instead.' : null);
          }}
        />
        <Button
          label="Copy code"
          disabled={!myCode}
          onPress={async () => {
            if (!myCode) return;
            const r = await copyText(myCode);
            setCodeMsg(r === 'copied' ? 'Code copied!' : 'Tell your friend this code.');
          }}
        />
      </View>
      {codeMsg ? <Text style={[font.small, { color: colors.mintDark }]}>{codeMsg}</Text> : null}
    </Card>
  );

  return (
    <View style={{ gap: space.md }}>
      <View style={styles.segs}>
        {VISIBLE_SECTIONS.map((sec) => (
          <Pressable key={sec.id} onPress={() => { setSection(sec.id); if (sec.id === 'team') markSeenNew('guild'); if (sec.id === 'ranks') markSeenNew('ranks'); }} style={[styles.seg, section === sec.id && styles.segOn]} accessibilityRole="tab" accessibilityState={{ selected: section === sec.id }} accessibilityLabel={sec.label}>
            <SocialIcon name={sec.id} color={section === sec.id ? colors.ink : colors.muted} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.segText, section === sec.id && { color: colors.ink }]}>{sec.label}</Text>
            {sec.id === 'friends' && incoming.length + tradesForMe + liveWaiting > 0 ? <View style={styles.segDot} /> : null}
            {sec.id === 'battle' && liveWaiting > 0 ? <View style={styles.segDot} /> : null}
            {sec.id === 'chat' && chatUnread > 0 ? <View style={styles.segDot} /> : null}
            {(sec.id === 'chat' && !chatUnread && newChat) || (sec.id === 'team' && newGuild) || (sec.id === 'ranks' && newRanks) ? <View style={[styles.segDot, { backgroundColor: '#FF8A5C' }]} /> : null}
          </Pressable>
        ))}
      </View>
      {section === 'chat' && <ChatList />}
      {section === 'team' && <GuildChatRow />}
      {section === 'team' && <Glow id="guild"><TeamCard initialJoin={initialGuild} onUsedInitialJoin={onUsedInitialGuild} /></Glow>}
      {section === 'battle' && !battlesOpen && <LockedCard feature="battles" />}
      {section === 'battle' && battlesOpen && !HIDDEN.catching && <Glow id="battles"><WildCard /></Glow>}
      {section === 'battle' && battlesOpen && (
        <>
          <View style={styles.playHead}>
            <Text style={font.h2}>Play</Text>
            <Pressable onPress={() => overlay.open(<TypeChart onClose={overlay.close} />)} style={({ pressed }) => [styles.typeBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Open the type chart">
              <View style={{ flexDirection: 'row' }}>
                {(['flower', 'tide', 'ember', 'moon'] as const).map((e, i) => <View key={e} style={[styles.typeDot, { backgroundColor: ELEMENT_COLOR[e], marginLeft: i ? -4 : 0 }]} />)}
              </View>
              <Text style={styles.typeBtnText}>Type chart</Text>
            </Pressable>
          </View>
          <ArenaCard />
          <BattleTiles tower={U.unlocked(state, 'tower') ? <View style={{ flex: 1 }}><Glow id="tower"><TowerCard /></Glow></View> : <View style={{ flex: 1 }}><LockedCard feature="tower" compact /></View>} onFriends={() => setSection('friends')} />
          <LiveBattlesCard />
          <SectionHead title="Ranked" />
          <RankedCard />
        </>
      )}
      {section === 'ranks' && <RanksCard />}
      {section === 'show' && !HIDDEN.fashionShow && <FashionShow />}
      {section === 'friends' && (
        <>
      <Glow id="level"><AccountLevelCard /></Glow>
      {(friends.length === 0 || inviteTop) && invite}
      {incoming.map((r) => (
        <View key={r.id} style={styles.request}>
          <View style={styles.newTag}><Text style={styles.newTagText}>NEW REQUEST</Text></View>
          <Avatar t={r.from} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.personName} numberOfLines={1}>{r.from.username}</Text>
            <Text style={font.small} numberOfLines={1}>wants to be friends{r.from.card?.streak ? ` · ${r.from.card.streak}-day streak` : ''}</Text>
          </View>
          <Pressable onPress={() => respond(r.id, false)} style={styles.decline} accessibilityRole="button" accessibilityLabel={`Decline ${r.from.username}`}>
            <Icon name="close" size={16} color={colors.muted} />
          </Pressable>
          <Button
            small
            primary
            label="Accept"
            onPress={() => {
              buzz('success');
              respond(r.id, true);
            }}
          />
        </View>
      ))}

      <LiveBattlesCard />
      <TradesCard />

      <Card>
        <SectionHead title="Friends" meta={friends.length ? (giftsLeft > 0 ? `${giftsLeft} of ${GIFTS_PER_DAY} gifts left today` : `More gifts in ${resetIn}`) : undefined} />
        {error ? <Text style={styles.msg}>{error}</Text> : null}
        {!loading && !error && friends.length === 0 ? (
          <View style={styles.empty}>
            <IconTile name="people" size={56} />
            <Text style={[font.body, { fontWeight: '800', textAlign: 'center' }]}>No friends yet</Text>
            <Text style={[font.small, { textAlign: 'center' }]}>
              Share your invite link with friends. You’ll see each other’s pets and streaks, and you can send each other gifts every day.
            </Text>
          </View>
        ) : null}
        {friends.map((f, i) => (
          <Pressable key={f.id} onPress={() => openFriend(f)} style={({ pressed }) => [styles.person, i < friends.length - 1 && styles.divider, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`Open ${f.username}'s profile`}>
            <Avatar t={f} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              {/* Wraps on small phones or big text, so the name is never cut short. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 2 }}>
                <Text style={[styles.personName, { flexShrink: 1 }]} numberOfLines={1}>{f.username}</Text>
                <PlayerLevel userId={f.id} />
                <RankTag userId={f.id} small />
                {activeToday(f) ? <View style={styles.onlineDot} /> : null}
                {friendUnread(f.id) ? (
                  <View style={styles.msgDot} accessibilityLabel={`${friendUnread(f.id)} new message${friendUnread(f.id) > 1 ? 's' : ''}`}>
                    <Text style={styles.msgDotText}>{friendUnread(f.id)} new</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 2 }}>
                <GuildTag userId={f.id} small />
                <Text style={[font.small, { flexShrink: 1 }]} numberOfLines={1}>
                  {f.card?.streak ?? 0}-day streak · {lastSeen(f)}
                </Text>
              </View>
              {f.giftedToday || giftsLeft === 0 ? (
                <Text style={[font.tiny, { color: colors.muted }]} numberOfLines={1}>{f.giftedToday ? `Gift again in ${resetIn}` : `More gifts in ${resetIn}`}</Text>
              ) : null}
            </View>
            {!f.giftedToday && giftsLeft > 0 ? (
              <Button
                small
                primary
                label="Gift"
                onPress={() => {
                  buzz('success');
                  gift(f.id);
                }}
              />
            ) : null}
          </Pressable>
        ))}
      </Card>

      {friends.length > 0 && !inviteTop && invite}
      <ContactFriendsCard />

      {outgoing.length > 0 && (
        <Card>
          <SectionHead title="Waiting on" meta={`${outgoing.length}`} />
          {outgoing.map((r) => (
            <View key={r.id} style={styles.person}>
              <Avatar t={r.to} />
              <Text style={[styles.personName, { flex: 1 }]}>{r.to.username}</Text>
              <Button small label="Cancel" onPress={() => remove(r.id)} />
            </View>
          ))}
        </Card>
      )}

        </>
      )}
      <AdCard />
    </View>
  );
}

/** Earned with any Rainbow badge tier. */
const RAINBOW_RING = { borderWidth: 3, borderTopColor: '#FF6B9A', borderRightColor: '#FFC53D', borderBottomColor: '#4CD7A0', borderLeftColor: '#A06BFF' } as const;

function Avatar({ t }: { t: Trainer }) {
  const p = t.card?.active;
  const sp = p ? SPECIES_BY_ID[p.speciesId] : undefined;
  return (
    <View style={[styles.avatar, t.card?.frame === 'rainbow' && RAINBOW_RING]}>
      {sp && p ? <PetSprite species={sp} stage={stageFor(p.xp)} size={48} shiny={p.shiny} skin={p.skin} hat={(p as any).hat} aura={(p as any).aura} /> : <Text style={{ fontSize: 24 }}>🥚</Text>}
      {sp && p ? <View style={styles.lv}><Text style={styles.lvText}>{levelFor(p.xp)}</Text></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  codeBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.tile, borderRadius: 16, padding: 12, marginTop: 4 },
  msgDot: { backgroundColor: '#E0567A', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  msgDotText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  segs: { flexDirection: 'row', gap: 2, backgroundColor: '#E2ECE7', borderRadius: 16, padding: 4 },
  seg: { flex: 1, alignItems: 'center', gap: 2, paddingTop: 8, paddingBottom: 7, paddingHorizontal: 2, borderRadius: 12, minHeight: 52 },
  segOn: { backgroundColor: '#FFFFFF' },
  segText: { fontWeight: '600', fontSize: 12, color: colors.muted },
  request: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 20, borderWidth: 2, borderColor: colors.gold, padding: 12, marginTop: 6 },
  newTag: { position: 'absolute', top: -11, left: 14, backgroundColor: '#FF6B5B', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  newTagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', letterSpacing: 0.6 },
  decline: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  declineText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  segDot: { position: 'absolute', top: 6, right: '22%', width: 9, height: 9, borderRadius: 5, backgroundColor: colors.peach, borderWidth: 2, borderColor: '#E2ECE7' },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  codeRow: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginVertical: space.xs },
  codeChar: { flex: 1, maxWidth: 44, height: 50, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  codeText: { fontSize: 26, fontWeight: '800', color: colors.mintDark },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, minHeight: 44, paddingVertical: 10, paddingHorizontal: 14, fontSize: 16, color: colors.ink, backgroundColor: colors.tile },
  msg: { fontSize: 13, fontWeight: '600', color: '#C4562F' },
  ok: { color: colors.mintDark },
  playHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 4 },
  typeBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line },
  typeDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: '#FFFFFF' },
  typeBtnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  personName: { fontWeight: '700', fontSize: 15, color: colors.ink, flexShrink: 1 },
  lv: { position: 'absolute', bottom: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  lvText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  avatar: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.mint },
  empty: { alignItems: 'center', gap: 4, paddingVertical: space.md, paddingHorizontal: space.sm },
});
