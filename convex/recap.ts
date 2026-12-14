import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { getMembership, isDateKey } from "./lib";
import { heavier, myDays } from "./history";
import { exerciseKey } from "./sets";
import { cleanVolume } from "./volume";

type Lift = { name: string; kg: number; reps: number; date: string };

// Retrospectiva de um período (mês ou ano): os números de quem pede e, no
// grupo, quanto cada pessoa treinou. Só conta treino publicado, como o ranking.
export const get = query({
  args: { groupId: v.id("groups"), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const group = await ctx.db.get("groups", args.groupId);
    const membership = await getMembership(ctx, args.groupId, userId);
    if (group === null || membership === null || !isDateKey(args.from) || !isDateKey(args.to) || args.from > args.to) return null;

    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", args.from).lte("date", args.to))
      .collect();
    const published = workouts.filter((workout) => workout.status === "published");
    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    // Um resumo por treino (quem treinou e quanto) em vez de uma linha por
    // pessoa e dia: o ano inteiro do grupo cabe em poucas centenas de leituras.
    const summaries = new Map(
      (
        await ctx.db
          .query("workoutTotals")
          .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", args.from).lte("date", args.to))
          .collect()
      ).map((row) => [row.workoutId as string, row]),
    );
    const rows: { userId: string; date: string; volume: number }[] = [];
    if ([...summaries.values()].every((row) => row.people !== undefined)) {
      for (const workout of published) {
        for (const person of summaries.get(workout._id)?.people ?? []) if (person.volume > 0) rows.push({ ...person, date: workout.date });
      }
    } else {
      // Resumos de antes do totals:backfill não têm as pessoas: lê o dia de cada uma.
      const ids = new Set(published.map((workout) => workout._id as string));
      const inGroup = new Set(members.map((member) => member.userId as string));
      const dayRows = await ctx.db
        .query("dayTotals")
        .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", args.from).lte("date", args.to))
        .collect();
      for (const row of dayRows) if (ids.has(row.workoutId) && inGroup.has(row.userId) && row.volume > 0) rows.push(row);
    }

    const people = new Map<string, { days: Set<string>; volume: number }>();
    const myDates = new Map<string, number>();
    for (const row of rows) {
      const person = people.get(row.userId) ?? { days: new Set<string>(), volume: 0 };
      person.days.add(row.date);
      person.volume += row.volume;
      people.set(row.userId, person);
      if (row.userId === userId) myDates.set(row.date, (myDates.get(row.date) ?? 0) + row.volume);
    }

    // Recordes: cada vez que a melhor série do dia num exercício passou da
    // melhor de antes. A primeira vez num exercício não conta como recorde.
    const trainedDates = new Set(myDates.keys());
    const favorites = new Map<string, { name: string; days: Set<string> }>();
    const bests = new Map<string, { kg: number; reps: number }>();
    const beaten = new Set<string>();
    let records = 0;
    let heaviest: Lift | null = null;
    const points = (await myDays(ctx, args.groupId, userId, args.to, true)).sort((a, b) => a.date.localeCompare(b.date));
    for (let at = 0; at < points.length; ) {
      const date = points[at].date;
      const today = new Map<string, Lift>();
      for (; at < points.length && points[at].date === date; at++) {
        const point = points[at];
        const key = exerciseKey(point.name);
        const current = today.get(key);
        if (current === undefined || heavier(point, current)) today.set(key, { name: point.name, kg: point.kg, reps: point.reps, date });
      }
      const counts = date >= args.from && trainedDates.has(date);
      for (const [key, lift] of today) {
        const before = bests.get(key);
        if (counts) {
          if (before !== undefined && heavier(lift, before)) {
            records++;
            beaten.add(key);
          }
          if (heaviest === null || heavier(lift, heaviest)) heaviest = lift;
          const favorite = favorites.get(key) ?? { name: lift.name, days: new Set<string>() };
          favorite.name = lift.name;
          favorite.days.add(date);
          favorites.set(key, favorite);
        }
        if (before === undefined || heavier(lift, before)) bests.set(key, { kg: lift.kg, reps: lift.reps });
      }
    }

    let favorite: { name: string; days: number } | null = null;
    for (const item of favorites.values()) {
      if (favorite === null || item.days.size > favorite.days) favorite = { name: item.name, days: item.days.size };
    }
    let bestDay: { date: string; volume: number } | null = null;
    for (const [date, volume] of myDates) if (bestDay === null || volume > bestDay.volume) bestDay = { date, volume: cleanVolume(volume) };

    const ranking = members
      .map((member) => {
        const person = people.get(member.userId);
        return { nickname: member.nickname, isMe: member.userId === userId, days: person?.days.size ?? 0, volume: cleanVolume(person?.volume ?? 0) };
      })
      .sort((a, b) => b.days - a.days || b.volume - a.volume || a.nickname.localeCompare(b.nickname));
    const myVolume = cleanVolume(people.get(userId)?.volume ?? 0);

    return {
      groupName: group.name,
      solo: group.solo === true,
      nickname: membership.nickname,
      volume: myVolume,
      days: myDates.size,
      volumePosition: myVolume > 0 ? 1 + ranking.filter((member) => member.volume > myVolume).length : null,
      favorite,
      heaviest,
      records,
      recordExercises: beaten.size,
      bestDay,
      timeline: [...myDates].map(([date, volume]) => ({ date, volume: cleanVolume(volume) })).sort((a, b) => a.date.localeCompare(b.date)),
      members: ranking,
      groupVolume: cleanVolume(rows.reduce((sum, row) => sum + row.volume, 0)),
      groupDays: new Set(rows.map((row) => row.date)).size,
    };
  },
});
