import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { supabase } from '../lib/supabase';
import { readCard, type PublicCard } from '../game/card';
import { useFriends, type Friend } from '../state/FriendsContext';
import { useChat } from '../state/ChatContext';
import { useOverlay } from './Overlay';
import { useGuildTag, usePlayerLevel } from '../lib/guildTags';
import { useBattle, useLiveBattle, useTradeOffer, friendOpponent } from './SocialPanels';
import { useOpenChat } from './Chat';
import FriendSheet from './FriendSheet';
import PetSprite from './PetSprite';
import RankTag from './RankTag';
import { FitSheet } from './ui';
import { Icon, type IconName } from './Icon';
import { buzz } from './fx';
import { colors } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { GIFTS_PER_DAY } from '../game/actions';
import { useAuth } from '../state/AuthContext';

/**
 * A player's card, opened by tapping their name in chat (and from leaderboards and member lists).
 * Not friends yet: Add friend, and a practice battle against their team. Trade and Gift wait until
 * you're friends. Friends: Message, Battle (live or practice), Trade, Gift, and the full profile.
 */

function usePlayer(userId: string) {
  const { friends } = useFriends();
  const friend = friends.find((f) => f.id === userId);
  const [loaded, setLoaded] = useState<{ username: string; card: PublicCard | null } | null>(null);
  useEffect(() => {
    if (friend) return;
    let live = true;
    supabase
      .from('profiles')
      .select('username, card')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (live && data) setLoaded({ username: data.username ?? 'Trainer', card: readCard(data.card) });
      });
    return () => {
      live = false;
    };
  }, [userId, friend]);
  return { friend, username: friend?.username ?? loaded?.username, card: friend ? friend.card : loaded?.card ?? null };
}

function initialOf(name?: string) {
  return (name ?? '?').trim().charAt(0).toUpperCase() || '?';
}
const AV_COLORS = ['#E0673A', '#8A56D6', '#2FB58A', '#2E7FD0', '#E3A81E', '#E0567A'];
export function avatarColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}

function Action({ label, sub, color, icon, onPress, disabled }: { label: string; sub: string; color: string; icon: IconName | 'trade'; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.action, disabled && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={`${label}. ${sub}`} accessibilityState={{ disabled }}>
      <View style={[styles.actionDot, { backgroundColor: color }]}>{icon === 'trade' ? <Text style={styles.tradeIcon}>⇄</Text> : <Icon name={icon} size={16} color="#FFFFFF" />}</View>
      <Text style={styles.actionLabel}>{label}</Text>
      <Text style={styles.actionSub} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );
}

export default function PlayerCard({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { user } = useAuth();
  const { friend, username, card } = usePlayer(userId);
  const { outgoing, incoming, addFriend, respond, gift, giftsLeft } = useFriends();
  const chat = useChat();
  const overlay = useOverlay();
  const openChat = useOpenChat();
  const battle = useBattle();
  const liveB = useLiveBattle();
  const tradeOffer = useTradeOffer();
  const guild = useGuildTag(userId);
  const level = usePlayerLevel(userId);
  const [msg, setMsg] = useState<string | null>(null);
  const [choose, setChoose] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const sent = outgoing.some((r) => r.to.id === userId);
  const theirReq = incoming.find((r) => r.from.id === userId);
  const name = username ?? '…';
  const asFriend = (friend ?? { id: userId, username: name, card, cardUpdatedAt: null, friendshipId: '', giftedToday: false }) as Friend;
  const opp = friendOpponent(asFriend);
  const team = (card?.team ?? []).slice(0, 3);
  if (userId === user?.id) return null;

  const practice = () => {
    if (!opp) return;
    onClose();
    // Strangers' practice battles aren't recorded against a friendship.
    battle(friend ? opp : { ...opp, friendId: undefined });
  };
  const add = async () => {
    buzz('success');
    if (theirReq) {
      await respond(theirReq.id, true);
      setMsg(`You and ${name} are friends now!`);
      return;
    }
    const r = await addFriend(name);
    setMsg(r.text);
  };

  return (
    <View style={styles.dim}>
      <FitSheet onClose={onClose}>
        <View style={styles.sheet}>
          <View style={styles.grab} />
          <View style={styles.head}>
            <View style={[styles.avatar, { backgroundColor: avatarColor(userId) }]}><Text style={styles.avatarText}>{initialOf(username)}</Text></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              <Text style={styles.sub} numberOfLines={1}>{[level ? `Level ${level}` : null, guild].filter(Boolean).join(' · ') || 'Trainer'}</Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {friend ? <View style={[styles.tag, { backgroundColor: '#E6F7EF' }]}><Text style={[styles.tagText, { color: '#1F8A5B' }]}>Friend</Text></View> : null}
                {card?.streak ? <View style={[styles.tag, { backgroundColor: '#FFE7DA' }]}><Text style={[styles.tagText, { color: '#B4532A' }]}>{card.streak}-day streak</Text></View> : null}
                <RankTag userId={userId} small />
              </View>
            </View>
          </View>

          {team.length ? (
            <>
              <Text style={styles.kicker}>THEIR TEAM</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {team.map((p, i) => {
                  const sp = SPECIES_BY_ID[p.speciesId];
                  return (
                    <View key={`${p.speciesId}${i}`} style={styles.pet}>
                      {sp ? <PetSprite species={sp} stage={stageFor(p.xp)} size={56} shiny={p.shiny} skin={p.skin} noShadow rays={false} /> : null}
                      <Text style={styles.petName} numberOfLines={1}>{p.nickname}</Text>
                      <Text style={styles.petLv}>Lv {levelFor(p.xp)}</Text>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          {friend ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <Action icon="mail" label="Message" sub="Friend chat" color="#4A8FE0" onPress={() => { onClose(); openChat(chat.dmRoom(userId), name, userId); }} />
              <Action icon="swords" label="Battle" sub="Live or practice" color="#E0573F" disabled={!opp} onPress={() => setChoose((c) => !c)} />
              <Action icon="trade" label="Trade" sub="Pick their sprite" color="#2E7FD0" onPress={() => { onClose(); tradeOffer(friend); }} />
              <Action
                icon="gift"
                label="Gift"
                sub={friend.giftedToday ? 'Sent today' : `${giftsLeft} left today`}
                color="#E3A81E"
                disabled={friend.giftedToday || giftsLeft <= 0}
                onPress={async () => {
                  buzz('success');
                  const r = await gift(userId);
                  setMsg(r === 'limit' ? `You've sent all ${GIFTS_PER_DAY} gifts for today.` : r === 'error' || r === 'not_friends' ? 'Couldn’t send that. Try again.' : `Gift sent to ${name}!`);
                }}
              />
            </View>
          ) : (
            <>
              <Pressable onPress={add} disabled={sent && !theirReq} style={({ pressed }) => [styles.addBtn, sent && !theirReq && styles.addBtnDone, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={[styles.addText, sent && !theirReq && { color: colors.mintDark }]}>{theirReq ? 'Accept friend request' : sent ? 'Request sent' : 'Add friend'}</Text>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Action icon="swords" label="Battle" sub={opp ? 'Practice vs their team' : 'No team yet'} color="#E0573F" disabled={!opp} onPress={practice} />
                <Action icon="trade" label="Trade" sub="After you're friends" color="#2E7FD0" disabled onPress={() => {}} />
                <Action icon="gift" label="Gift" sub="After you're friends" color="#E3A81E" disabled onPress={() => {}} />
              </View>
            </>
          )}

          {choose && friend && opp ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => { setChoose(false); liveB.challenge(friend, (t) => setMsg(t)); }} style={[styles.choose, { backgroundColor: '#E0567A' }]} accessibilityRole="button">
                <Text style={styles.chooseTitle}>Live battle</Text>
                <Text style={styles.chooseSub}>{name} picks their own moves</Text>
              </Pressable>
              <Pressable onPress={practice} style={[styles.choose, { backgroundColor: '#5B6BB5' }]} accessibilityRole="button">
                <Text style={styles.chooseTitle}>Practice</Text>
                <Text style={styles.chooseSub}>Battle their team now</Text>
              </Pressable>
            </View>
          ) : null}

          {msg ? <Text style={styles.msg}>{msg}</Text> : null}

          {friend ? (
            <Pressable onPress={() => overlay.setTop(<FriendSheet friend={friend} onClose={() => overlay.setTop(null)} />)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 6 }}>
              <Text style={styles.link}>See full profile ›</Text>
            </Pressable>
          ) : (
            <View style={styles.safety}>
              <Pressable
                onPress={async () => {
                  if (blocked) return;
                  const ok = await chat.block(userId);
                  setBlocked(ok);
                  setMsg(ok ? `${name} is blocked. You won't see their messages.` : 'Couldn’t block right now. Try again.');
                }}
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={styles.safetyText}>{blocked ? 'Blocked' : 'Block'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </FitSheet>
    </View>
  );
}

function QRow({ label, color, onPress, disabled }: { label: string; color?: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.qrow, pressed && { backgroundColor: '#F2F5F4' }, disabled && { opacity: 0.45 }]} accessibilityRole="button">
      <Text style={[styles.qtext, color ? { color } : null]}>{label}</Text>
    </Pressable>
  );
}

/** Press and hold a name: a short menu of quick actions. */
export function PlayerQuickMenu({ userId, onClose, onReport }: { userId: string; onClose: () => void; onReport?: () => void }) {
  const { friend, username, card } = usePlayer(userId);
  const { outgoing, incoming, addFriend, respond } = useFriends();
  const chat = useChat();
  const overlay = useOverlay();
  const battle = useBattle();
  const level = usePlayerLevel(userId);
  const [msg, setMsg] = useState<string | null>(null);
  const name = username ?? '…';
  const sent = outgoing.some((r) => r.to.id === userId);
  const theirReq = incoming.find((r) => r.from.id === userId);
  const opp = friendOpponent((friend ?? { id: userId, username: name, card }) as Friend);
  return (
    <Pressable style={styles.qdim} onPress={onClose} accessibilityLabel="Close">
      <Pressable style={styles.qbox} onPress={() => {}}>
        <View style={styles.qhead}>
          <View style={[styles.qav, { backgroundColor: avatarColor(userId) }]}><Text style={styles.qavText}>{initialOf(username)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.qname} numberOfLines={1}>{name}</Text>
            <Text style={styles.qsub}>{[level ? `Level ${level}` : null, friend ? 'Friend' : 'Not friends yet'].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        {msg ? <Text style={[styles.msg, { paddingHorizontal: 16, paddingBottom: 8 }]}>{msg}</Text> : null}
        {!friend ? (
          <QRow
            label={theirReq ? 'Accept friend request' : sent ? 'Request sent' : 'Add friend'}
            color="#1F8A5B"
            disabled={sent && !theirReq}
            onPress={async () => {
              buzz('success');
              if (theirReq) {
                await respond(theirReq.id, true);
                setMsg(`You and ${name} are friends now!`);
              } else setMsg((await addFriend(name)).text);
            }}
          />
        ) : null}
        <QRow label={friend ? 'Battle' : 'Battle (practice)'} disabled={!opp} onPress={() => { if (!opp) return; onClose(); battle(friend ? opp : { ...opp, friendId: undefined }); }} />
        <QRow label="View card" onPress={() => { onClose(); overlay.setTop(<PlayerCard userId={userId} onClose={() => overlay.setTop(null)} />); }} />
        {onReport ? <QRow label="Report" color="#C4562F" onPress={() => { onClose(); onReport(); }} /> : null}
        <QRow
          label="Block"
          color="#C4562F"
          onPress={async () => {
            const ok = await chat.block(userId);
            setMsg(ok ? `${name} is blocked.` : 'Couldn’t block right now.');
          }}
        />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.55)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: '#F4F7F5', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, paddingBottom: 30, gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5DDDA', alignSelf: 'center', marginBottom: 2 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '900' },
  name: { fontSize: 22, fontWeight: '900', color: colors.ink },
  sub: { fontSize: 13, fontWeight: '700', color: colors.muted },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontSize: 11, fontWeight: '900' },
  kicker: { fontSize: 12, fontWeight: '900', color: colors.muted, letterSpacing: 0.5, marginTop: 4 },
  pet: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, alignItems: 'center', paddingVertical: 6 },
  petName: { fontSize: 12, fontWeight: '900', color: colors.ink, maxWidth: '90%' },
  petLv: { fontSize: 10, fontWeight: '800', color: colors.muted },
  action: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  actionDot: { width: 32, height: 32, borderRadius: 16, marginBottom: 2, alignItems: 'center', justifyContent: 'center' },
  tradeIcon: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  actionLabel: { fontSize: 13, fontWeight: '900', color: colors.ink },
  actionSub: { fontSize: 10, fontWeight: '800', color: '#8A9A95', textAlign: 'center' },
  addBtn: { backgroundColor: colors.mintDark, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  addBtnDone: { backgroundColor: '#E6F7EF' },
  addText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  choose: { flex: 1, borderRadius: 14, padding: 10 },
  chooseTitle: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  chooseSub: { color: '#FFFFFF', fontWeight: '700', fontSize: 11, opacity: 0.9 },
  msg: { fontSize: 13, fontWeight: '800', color: colors.mintDark, textAlign: 'center' },
  link: { fontSize: 14, fontWeight: '900', color: '#2E7FD0' },
  safety: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 2 },
  safetyText: { fontSize: 13, fontWeight: '900', color: '#8A9A95' },
  qdim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.35)', alignItems: 'center', justifyContent: 'center' },
  qbox: { width: 260, backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden' },
  qhead: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14 },
  qav: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  qavText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  qname: { fontSize: 15, fontWeight: '900', color: colors.ink },
  qsub: { fontSize: 11, fontWeight: '800', color: '#8A9A95' },
  qrow: { paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: '#EEF2F1' },
  qtext: { fontSize: 15, fontWeight: '900', color: colors.ink },
});
