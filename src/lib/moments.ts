import { useGame } from '../state/GameContext';
import * as A from '../game/actions';
import { useRef, useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { OwnedPet } from '../game/types';
import { SPECIES_BY_ID } from '../game/species';
import { SKIN_INFO } from '../game/skins';
import type { Skin } from '../game/types';

/** Posts a hatch or a wild catch to your guild chat (does nothing if you're not in a guild). */
export function postMoment(type: 'hatch' | 'catch', pet: OwnedPet): void {
  const sp = SPECIES_BY_ID[pet.speciesId];
  if (!sp) return;
  supabase
    .rpc('post_moment', { p_type: type, p_species: pet.speciesId, p_rarity: sp.rarity, p_skin: pet.skin ?? null, p_shiny: !!pet.shiny })
    .then(
      () => {},
      () => {},
    );
}

/** A moment's words split around the skin name, so chat can color the skin word. */
export function momentParts(type: string | undefined, speciesId: string, skin?: string, shiny?: boolean): { before: string; skin?: Skin; after: string } {
  const name = SPECIES_BY_ID[speciesId]?.name ?? 'a sprite';
  const sk = !shiny && skin && SKIN_INFO[skin as Skin] ? (skin as Skin) : undefined;
  if (!sk) return { before: momentText(type, speciesId, skin, shiny), after: '' };
  const article = /^[aeiou]/i.test(SKIN_INFO[sk].label) ? 'an' : 'a';
  return type === 'catch' ? { before: 'caught a wild ', skin: sk, after: ` ${name}!` } : { before: `hatched ${article} `, skin: sk, after: ` ${name}!` };
}

/** Words for a moment card, e.g. "hatched an Omu!". */
export function momentText(type: string | undefined, speciesId: string, skin?: string, shiny?: boolean): string {
  const name = SPECIES_BY_ID[speciesId]?.name ?? 'a sprite';
  const look = shiny ? 'shiny ' : skin ? `${SKIN_INFO[skin as Skin]?.label ?? skin[0].toUpperCase() + skin.slice(1)} ` : '';
  const full = `${look}${name}`;
  const article = /^[aeiou]/i.test(full) ? 'an' : 'a';
  return type === 'catch' ? `caught a wild ${full}!` : `hatched ${article} ${full}!`;
}

export const REACTIONS = ['🎉', '❤️', '😮', '🔥', '👏', '😂', '🙋', '😭'] as const;
export type Reaction = { emoji: string; n: number; mine: boolean };

/** Reaction counts for a chat room, refreshed when messages arrive and every 15 seconds while open. */
export function useRoomReactions(room: string, bump: number) {
  const [byMsg, setByMsg] = useState<Record<number, Reaction[]>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('room_reactions', { p_room: room });
    if (error || !Array.isArray(data)) return;
    const out: Record<number, Reaction[]> = {};
    (data as any[]).forEach((r) => {
      (out[r.message_id] ??= []).push({ emoji: r.emoji, n: r.n, mine: r.mine });
    });
    Object.values(out).forEach((l) => l.sort((a, b) => REACTIONS.indexOf(a.emoji as any) - REACTIONS.indexOf(b.emoji as any)));
    setByMsg(out);
  }, [room]);
  const byMsgRef = useRef(byMsg);
  byMsgRef.current = byMsg;
  useEffect(() => {
    load();
  }, [load, bump]);
  useEffect(() => {
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);
  const { apply } = useGame();
  const toggle = useCallback(
    async (messageId: number, emoji: string) => {
      // Counts toward the Cheerleader badge when you add a reaction (not when you take one back).
      if (!(byMsgRef.current[messageId] ?? []).some((x) => x.emoji === emoji && x.mine)) apply((s) => A.bumpStat(s, 'reactions'));
      // Show it right away, then check with the server.
      setByMsg((b) => {
        const list = [...(b[messageId] ?? [])];
        const i = list.findIndex((x) => x.emoji === emoji);
        if (i >= 0 && list[i].mine) {
          const n = list[i].n - 1;
          if (n <= 0) list.splice(i, 1);
          else list[i] = { ...list[i], n, mine: false };
        } else if (i >= 0) list[i] = { ...list[i], n: list[i].n + 1, mine: true };
        else list.push({ emoji, n: 1, mine: true });
        return { ...b, [messageId]: list };
      });
      await supabase.rpc('toggle_reaction', { p_message: messageId, p_emoji: emoji });
      load();
    },
    [load],
  );
  return { byMsg, toggle };
}
